// Claude integration for Accountable.
// Replaces window.websim.chat.completions.create with the Anthropic Messages API.
// The call shape stays the same as on Websim — complete({messages, json, schema}) → {content} —
// so the app's prompts, parsing and validation logic are untouched.
//
// Two connection modes (Menu → Claude AI):
//  • direct: the browser/APK calls api.anthropic.com with your own API key stored on this device;
//  • proxy:  the app calls your own server (server/server.mjs), which holds the key (ANTHROPIC_API_KEY).

const CONFIG_KEY = 'accountable-ai-config';
export const AI_MODELS = [
  ['claude-sonnet-5-5', 'Claude Sonnet 5.5 (recomandat)'],
  ['claude-opus-5-5', 'Claude Opus 5.5 (cel mai atent, mai scump)'],
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (rapid, ieftin)']
];
const DEFAULTS = { mode: 'direct', apiKey: '', model: AI_MODELS[0][0], serverUrl: '', serverToken: '' };

export function getAIConfig() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}
export function setAIConfig(config) {
  const next = { ...getAIConfig(), ...config };
  next.serverUrl = String(next.serverUrl || '').trim().replace(/\/+$/, '');
  next.apiKey = String(next.apiKey || '').trim();
  next.serverToken = String(next.serverToken || '').trim();
  localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
  return next;
}
// Base URL of the self-hosted server ('' = same origin as the app). Also used by Backup & Sync.
export function serverBase() { return getAIConfig().serverUrl || ''; }
// Extra header for the own server when it is protected with ACCESS_TOKEN.
export function serverHeaders() { const t = getAIConfig().serverToken; return t ? { 'x-access-token': t } : {}; }
export function aiReady() {
  const c = getAIConfig();
  return c.mode === 'proxy' ? true : !!c.apiKey;
}

// OpenAI/Websim-style content → Anthropic content blocks.
function toBlocks(content) {
  if (typeof content === 'string') return [{ type: 'text', text: content }];
  return (content || []).map(part => {
    if (part.type === 'text') return { type: 'text', text: part.text };
    if (part.type === 'image_url') {
      const url = part.image_url?.url || '';
      const m = url.match(/^data:([^;]+);base64,(.*)$/);
      if (!m) return { type: 'image', source: { type: 'url', url } };
      return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } };
    }
    return part;
  });
}
// Anthropic requires the conversation to start with "user" and alternate roles.
function toMessages(list) {
  const out = [];
  for (const m of list) {
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    const blocks = toBlocks(m.content);
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content.push(...blocks);
    else out.push({ role: m.role, content: blocks });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

// A permissive schema for {"records":[...]} document extraction (json:true without schema).
const RECORDS_SCHEMA = { type: 'object', properties: { records: { type: 'array', items: { type: 'object' } } }, required: ['records'] };

async function post(body) {
  const c = getAIConfig();
  let url, headers = { 'content-type': 'application/json' };
  if (c.mode === 'proxy') {
    url = (c.serverUrl || '') + '/api/ai/messages';
    headers = { ...headers, ...serverHeaders() };
  } else {
    if (!c.apiKey) throw new Error('Claude nu este configurat. Deschide Meniu → Claude AI și adaugă cheia API.');
    url = 'https://api.anthropic.com/v1/messages';
    headers = { ...headers, 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
  }
  let response;
  try { response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }); }
  catch (e) { throw new Error('Nu mă pot conecta la Claude (' + (e.message || 'rețea indisponibilă') + ').'); }
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) {
    const msg = data?.error?.message || data?.error || ('HTTP ' + response.status);
    if (response.status === 401) throw new Error('Cheia API Claude este invalidă sau lipsește (' + msg + ').');
    if (response.status === 429) throw new Error('Limită Claude atinsă. Încearcă din nou peste câteva secunde.');
    throw new Error('Eroare Claude: ' + msg);
  }
  return data;
}

/**
 * Same contract as websim.chat.completions.create:
 *   messages: [{role:'system'|'user'|'assistant', content: string | parts[]}]
 *   json: true    → content is a JSON string ({"records":[...]})
 *   schema: {...} → content is a JSON string matching the schema
 * Returns {content: string}.
 */
export async function complete({ messages, json = false, schema = null, maxTokens = 16000 }) {
  const c = getAIConfig();
  const system = messages.filter(m => m.role === 'system').map(m => typeof m.content === 'string' ? m.content : toBlocks(m.content).map(b => b.text || '').join('\n')).join('\n\n');
  const body = { model: c.model || DEFAULTS.model, max_tokens: maxTokens, messages: toMessages(messages) };
  if (system) body.system = system;
  if (json || schema) {
    // Forced tool use guarantees a parseable JSON object.
    body.tools = [{ name: 'return_result', description: 'Return the extracted result as structured JSON.', input_schema: schema || RECORDS_SCHEMA }];
    body.tool_choice = { type: 'tool', name: 'return_result' };
  }
  const data = await post(body);
  if (json || schema) {
    const tool = (data.content || []).find(b => b.type === 'tool_use');
    if (tool) return { content: JSON.stringify(tool.input) };
  }
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  if (!text && data.stop_reason === 'max_tokens') throw new Error('Răspunsul Claude a fost prea lung. Încearcă un document mai scurt.');
  return { content: text };
}

// Quick connectivity check used by the settings screen.
export async function testConnection() {
  const r = await complete({ messages: [{ role: 'user', content: 'Reply with exactly: OK' }], maxTokens: 20 });
  return r.content;
}
