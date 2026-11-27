// Accountable self-hosted server (Node 18+, no dependencies).
//   • serves the built app from ../www
//   • /api/ai/messages  → proxy to Claude (key stays on the server: ANTHROPIC_API_KEY)
//   • /api/backup/*     → encrypted Backup & Sync, a faithful port of the former Websim worker
//                          (server.js: D1 database + blob store) to local files in DATA_DIR.
//
// Start:  ANTHROPIC_API_KEY=sk-ant-... node server/server.mjs
// Env:    PORT (8080) · HOST (0.0.0.0) · DATA_DIR (./data) · ACCESS_TOKEN (optional: required x-access-token header)
//         CORS_ORIGIN (default *) · STATIC_DIR (../www) · ANTHROPIC_BASE_URL (default https://api.anthropic.com)

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const STATIC_DIR = path.resolve(process.env.STATIC_DIR || path.join(here, '..', 'www'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(here, '..', 'data'));
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || '';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const API_KEY = process.env.ANTHROPIC_API_KEY || '';
const API_BASE = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
const VAULTS = path.join(DATA_DIR, 'vaults'), BLOBS = path.join(DATA_DIR, 'blobs');
fs.mkdirSync(VAULTS, { recursive: true });
fs.mkdirSync(BLOBS, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.jsx': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type,x-backup-code,x-account-id,x-access-token');
  res.setHeader('Access-Control-Max-Age', '86400');
}
function json(res, data, status = 200) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}
const fail = (res, message, status = 400) => json(res, { error: message }, status);
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const parts = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

// ---------- Static files ----------
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(STATIC_DIR, path.normalize(rel));
  if (!file.startsWith(STATIC_DIR)) return fail(res, 'Not found', 404);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

// ---------- Claude proxy ----------
async function aiProxy(req, res) {
  if (!API_KEY) return fail(res, 'ANTHROPIC_API_KEY is not set on the server.', 500);
  let body;
  try { body = JSON.parse((await readBody(req, 40 * 1024 * 1024)).toString('utf8')); } catch (e) { return fail(res, e.status === 413 ? 'Request too large.' : 'Invalid JSON.', e.status || 400); }
  try {
    const r = await fetch(API_BASE + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body) });
    res.writeHead(r.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    fail(res, 'Claude is unreachable from the server: ' + e.message, 502);
  }
}

// ---------- Backup & Sync (port of the Websim worker) ----------
const normalizeCode = v => typeof v === 'string' && /^[a-f0-9]{64}$/i.test(v) ? v.toLowerCase() : null;
const sha256 = v => crypto.createHash('sha256').update(v).digest('hex');
const itemValid = v => /^(?:m-[a-f0-9]{32}|[fp]-[a-f0-9-]{36}-[a-f0-9]{16})$/i.test(v || '');
const vaultFile = id => path.join(VAULTS, id + '.json');
function loadVault(id) { try { return JSON.parse(fs.readFileSync(vaultFile(id), 'utf8')); } catch { return null; } }
function saveVault(v) { const f = vaultFile(v.vault_id), tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(v)); fs.renameSync(tmp, f); }
const status = v => ({ revision: v.revision, manifestKey: v.manifest_key, manifestChunks: v.manifest_chunks, contentHash: v.content_hash, fileCount: v.file_count, updatedAt: v.updated_at });

async function backup(req, res, url) {
  const userId = req.headers['x-account-id'] || '';
  let bodyBuf = null;
  if (req.method === 'POST') bodyBuf = await readBody(req, 2 * 1024 * 1024);
  let bodyJson = null;
  if (bodyBuf) { try { bodyJson = JSON.parse(bodyBuf.toString('utf8') || '{}'); } catch { bodyJson = {}; } }
  const code = normalizeCode(req.headers['x-backup-code'] || url.searchParams.get('code') || (bodyJson?.code ?? ''));
  if (!code) return fail(res, 'Enter a valid 64-character sync code.', 400);
  const vaultId = sha256(code);

  if (url.pathname === '/api/backup/vault' && req.method === 'POST') {
    if (!userId) return fail(res, 'Sign in to create and sync a backup.', 401);
    const existing = loadVault(vaultId);
    if (existing) {
      if (existing.user_id !== userId) return fail(res, 'This code belongs to another account.', 403);
      return json(res, { ok: true, owner: true, ...status(existing) });
    }
    const now = new Date().toISOString();
    const v = { vault_id: vaultId, user_id: userId, revision: 0, manifest_key: null, manifest_chunks: 0, content_hash: null, file_count: 0, updated_at: now, chunks: {}, writers: {} };
    saveVault(v);
    return json(res, { ok: true, owner: true, ...status(v) });
  }
  if (url.pathname === '/api/backup/vault' && req.method === 'GET') {
    const v = loadVault(vaultId);
    if (!v) return fail(res, 'No backup exists for this code.', 404);
    return json(res, { ok: true, owner: !!userId, creator: !!userId && userId === v.user_id, ...status(v) });
  }
  const vault = loadVault(vaultId);
  if (!vault) return fail(res, 'No backup exists for this code.', 404);

  if (url.pathname === '/api/backup/chunk' && req.method === 'PUT') {
    if (!userId) return fail(res, 'Sign in to sync this backup.', 401);
    const item = url.searchParams.get('item') || '', index = Number(url.searchParams.get('index'));
    if (!itemValid(item) || !Number.isInteger(index) || index < 0 || index > 20000) return fail(res, 'Invalid backup chunk address.');
    let bytes;
    try { bytes = await readBody(req, 1100000); } catch { return fail(res, 'Backup chunks must be between 1 byte and 1.1 MB.'); }
    if (!bytes.length) return fail(res, 'Backup chunks must be between 1 byte and 1.1 MB.');
    const blobName = 'accountable-encrypted-' + crypto.randomUUID() + '.bin';
    fs.writeFileSync(path.join(BLOBS, blobName), bytes);
    const fresh = loadVault(vaultId); // re-read: other chunks may have been written meanwhile
    const key = item + '|' + index, prior = fresh.chunks[key];
    fresh.chunks[key] = { user_id: userId, blob: blobName, byte_size: bytes.length, created_at: new Date().toISOString() };
    saveVault(fresh);
    if (prior?.blob) fs.rm(path.join(BLOBS, prior.blob), { force: true }, () => {});
    return json(res, { ok: true, bytes: bytes.length });
  }
  if (url.pathname === '/api/backup/chunk' && req.method === 'GET') {
    const item = url.searchParams.get('item') || '', index = Number(url.searchParams.get('index'));
    if (!itemValid(item) || !Number.isInteger(index) || index < 0 || index > 20000) return fail(res, 'Invalid backup chunk address.');
    const row = vault.chunks[item + '|' + index];
    if (!row) return fail(res, 'Backup chunk not found.', 404);
    let data;
    try { data = fs.readFileSync(path.join(BLOBS, row.blob)); } catch { return fail(res, 'Encrypted file storage is temporarily unavailable.', 502); }
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' });
    return res.end(data);
  }
  if (url.pathname === '/api/backup/commit' && req.method === 'POST') {
    if (!userId) return fail(res, 'Sign in to sync this backup.', 401);
    const b = bodyJson;
    if (!b || !itemValid(b.manifestKey) || !b.manifestKey.startsWith('m-') || !Number.isInteger(b.manifestChunks) || b.manifestChunks < 1 || b.manifestChunks > 20000 || !Number.isInteger(b.expectedRevision) || !/^[a-f0-9]{64}$/i.test(b.contentHash || '') || !Number.isInteger(b.fileCount) || b.fileCount < 0 || b.fileCount > 100000) return fail(res, 'Invalid backup manifest commit.');
    // Synchronous read-check-write: atomic within Node's single thread.
    const v = loadVault(vaultId);
    if (b.expectedRevision !== v.revision) return json(res, { error: 'The cloud backup changed on another device. Load the latest version before syncing.', conflict: true, revision: v.revision, contentHash: v.content_hash }, 409);
    const n = Object.keys(v.chunks).filter(k => k.startsWith(b.manifestKey + '|')).length;
    if (n !== b.manifestChunks) return fail(res, 'The manifest is incomplete; the previous cloud backup remains active.', 409);
    const now = new Date().toISOString();
    Object.assign(v, { revision: v.revision + 1, manifest_key: b.manifestKey, manifest_chunks: b.manifestChunks, content_hash: b.contentHash.toLowerCase(), file_count: b.fileCount, updated_at: now });
    v.writers[userId] = now;
    saveVault(v);
    return json(res, { ok: true, revision: v.revision, contentHash: v.content_hash, fileCount: v.file_count, updatedAt: now });
  }
  return fail(res, 'Not found', 404);
}

http.createServer(async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      if (ACCESS_TOKEN && req.headers['x-access-token'] !== ACCESS_TOKEN) return fail(res, 'Invalid server access code.', 401);
      if (url.pathname === '/api/ai/messages' && req.method === 'POST') return await aiProxy(req, res);
      if (url.pathname.startsWith('/api/backup/')) return await backup(req, res, url);
      return fail(res, 'Not found', 404);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 'Method not allowed', 405);
    serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) fail(res, e.message || 'Server error', e.status || 500);
  }
}).listen(PORT, HOST, () => console.log('Accountable running on http://localhost:' + PORT + (API_KEY ? ' · Claude proxy ready' : ' · Claude proxy disabled (no ANTHROPIC_API_KEY)')));
