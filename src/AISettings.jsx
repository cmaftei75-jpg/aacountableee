// Menu → Claude AI & server: where Claude (and the optional own server) is configured.
import React, { useState } from "react";
import { Sparkles, KeyRound, Server, CheckCircle2 } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { Field } from "./ui.jsx";
import { AI_MODELS, getAIConfig, setAIConfig, testConnection } from "./ai.js";

export default function AISettings({ onSaved }) {
  const [draft, setDraft] = useState(getAIConfig);
  const [status, setStatus] = useState("");
  const [testing, setTesting] = useState(false);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  async function test() {
    setAIConfig(draft);
    setTesting(true);
    setStatus("Verific conexiunea cu Claude…");
    try {
      const reply = await testConnection();
      setStatus("Conectat ✓ Claude a răspuns: " + reply);
    } catch (e) {
      setStatus(e.message);
    } finally {
      setTesting(false);
    }
  }
  function save(e) {
    e.preventDefault();
    setAIConfig(draft);
    onSaved?.();
  }

  return <form className="ai-settings" onSubmit={save}>
    <div className="coach-intro">
      <span className="coach-mark"><Sparkles size={26} /></span>
      <h2>Claude este asistentul AI al aplicației.</h2>
      <p>Citește facturile și extrasele bancare și răspunde la întrebări despre sold, TVA, venituri și profit pe baza datelor din registrul tău.</p>
    </div>
    <div className="lang-switch" role="group" aria-label="Mod conectare">
      <button type="button" className={draft.mode === "direct" ? "active" : ""} aria-pressed={draft.mode === "direct"} onClick={() => set("mode", "direct")}>
        <KeyRound size={15} /> Cheie API
      </button>
      <button type="button" className={draft.mode === "proxy" ? "active" : ""} aria-pressed={draft.mode === "proxy"} onClick={() => set("mode", "proxy")}>
        <Server size={15} /> Serverul meu
      </button>
    </div>
    {draft.mode === "direct" ? <Field label="Cheie API Anthropic" hint="Se păstrează doar pe acest dispozitiv. O obții din console.anthropic.com → API Keys.">
      <input type="password" autoComplete="off" spellCheck="false" value={draft.apiKey} onChange={(e) => set("apiKey", e.target.value)} placeholder="sk-ant-…" />
    </Field> : <div className="notice">
      Aplicația trimite cererile către serverul tău (server/server.mjs), care păstrează cheia în variabila ANTHROPIC_API_KEY. Cheia nu ajunge pe telefon.
    </div>}
    <Field label="Model Claude">
      <select value={draft.model} onChange={(e) => set("model", e.target.value)}>
        {AI_MODELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </Field>
    <Field label="Adresa serverului (opțional)" hint="Necesară pentru modul „Serverul meu” și pentru Backup & Sync în cloud când aplicația rulează ca APK. Gol = același server de pe care se încarcă aplicația.">
      <input type="url" inputMode="url" autoComplete="off" value={draft.serverUrl} onChange={(e) => set("serverUrl", e.target.value)} placeholder="https://contabil.exemplu.ro" />
    </Field>
    <Field label="Cod de acces server (opțional)" hint="Doar dacă ai pornit serverul cu ACCESS_TOKEN.">
      <input type="password" autoComplete="off" value={draft.serverToken} onChange={(e) => set("serverToken", e.target.value)} />
    </Field>
    {status && <p className="backup-status" aria-live="polite">{status}</p>}
    <button type="button" className="secondary" disabled={testing} onClick={test}>
      <CheckCircle2 size={17} /> Testează conexiunea
    </button>
    <button className="primary">Salvează</button>
    <p className="fine-print">
      Datele din registru și documentele sunt trimise către Claude (Anthropic) doar când imporți un document sau pui o întrebare.
    </p>
  </form>;
}
