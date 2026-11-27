import React, { useState } from "react";
import { Modal, Field, PdfView } from "./ui.jsx";
import { ArrowUpRight, ArrowDownLeft, FileText, ChevronDown, Check, PenLine, X } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { money, cents } from "./engine.js";
import { validBankDate, bankKey } from "./bank-import.js";
import { paymentName } from "./bank-actions.js";
const fmt = (d) => validBankDate(d) ? (new Date(d + "T12:00:00")).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Verify date";
const validRow = (r) => validBankDate(r.date) && r.value.trim() !== "" && Number.isFinite(Number(r.value.replace(",", ".")));
function BankReview({ document, existing, queueLeft = 0, onClose, onSave }) {
  const [account, setAccount] = useState(document.account || "");
  const keys = new Set(existing.map(bankKey));
  const [rows, setRows] = useState(() => document.rows.map((r) => ({ ...r, value: r.amount === null ? "" : (r.amount / 100).toFixed(2), selected: !keys.has(bankKey({ ...r, account: document.account })), duplicate: keys.has(bankKey({ ...r, account: document.account })) })));
  const [error, setError] = useState(""), [saving, setSaving] = useState(false), [editing, setEditing] = useState(null), [draft, setDraft] = useState(null), [editError, setEditError] = useState(""), [original, setOriginal] = useState(false), [editAccount, setEditAccount] = useState(false), [accountDraft, setAccountDraft] = useState(account);
  const update = (i, patch) => setRows((s) => s.map((r, j) => i === j ? { ...r, ...patch } : r));
  const chosen = rows.filter((r) => r.selected), total = chosen.reduce((s, r) => s + cents(r.value), 0);
  const sorted = rows.map((r, i) => ({ r, i })).sort((a, b) => String(b.r.date).localeCompare(String(a.r.date)) || a.i - b.i);
  function openRow(i) {
    setEditing(i);
    setDraft({ ...rows[i] });
    setEditError("");
  }
  function finishEdit() {
    if (!validRow(draft)) {
      setEditError("Verifică data și suma tranzacției.");
      return;
    }
    update(editing, draft);
    setEditing(null);
    setDraft(null);
  }
  async function save() {
    setError("");
    if (!account.trim()) {
      setAccountDraft(account);
      setEditAccount(true);
      return;
    }
    if (!chosen.length) return setError("Selectează cel puțin o tranzacție.");
    const invalid = rows.findIndex((r) => r.selected && !validRow(r));
    if (invalid >= 0) {
      openRow(invalid);
      setEditError("Verifică data și suma înainte de import.");
      return;
    }
    setSaving(true);
    try {
      await onSave(chosen.map((r) => ({ date: r.date, amount: cents(r.value), description: r.description, counterparty: r.counterparty || "", communication: r.communication || "", paymentType: r.paymentType || "", account: account.trim(), sourceRow: r.sourceRow })));
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  return <>
    <Modal title="BANK PAYMENTS" full={true} onClose={() => {
      if (!saving) onClose();
    }}>
      <div className="bank-import-review">
        <div className="bank-import-account">
          <button onClick={() => {
            setAccountDraft(account);
            setEditAccount(true);
          }}>
            {account || "Select account"}
            <ChevronDown size={13} />
          </button>
          <button aria-label="Original statement" onClick={() => setOriginal(true)}>
            <FileText size={18} />
          </button>
        </div>
        <div className="bank-list-title">
          <span>
            <b>{rows.length}</b>
            {" Bank payments"}
            {queueLeft > 0 && <small>{" · +"}{queueLeft}{" more files"}</small>}
          </span>
          <span className="bank-review-hint">Review before import</span>
        </div>
        <div className="bank-payments">
          {sorted.map(({ r, i }) => <div key={r.sourceRow} className={"bank-import-line " + (!r.selected ? "excluded" : "")}>
            <button className={"bank-review-select " + (r.selected ? "checked" : "")} aria-label={(r.selected ? "Exclude " : "Include ") + paymentName(r)} aria-pressed={r.selected} onClick={() => update(i, { selected: !r.selected })}>
              {r.selected ? <Check size={12} /> : null}
            </button>
            <button className="bank-payment" onClick={() => openRow(i)} aria-label={"Review " + paymentName(r)}>
              <span className="bank-payment-icon">
                {cents(r.value) < 0 ? <ArrowUpRight size={21} /> : <ArrowDownLeft size={21} />}
              </span>
              <span className="bank-payment-body">
                <span className="bank-payment-top">
                  <b>{paymentName(r)}</b>
                  <strong>{r.value.trim() ? money(cents(r.value)) : "—"}</strong>
                </span>
                <small>{r.communication || r.description || "No communication"}</small>
                <span className="bank-payment-bottom">
                  <time>{fmt(r.date)}</time>
                  <span className="bank-missing">
                    {!validRow(r) ? "Verify details" : r.duplicate ? "Possible duplicate" : "To classify"}
                  </span>
                </span>
              </span>
            </button>
          </div>)}
        </div>
        {!rows.length && <div className="notice">
          Nu au putut fi identificate tranzacții. Încearcă un extras lizibil sau fișierul CSV al băncii.
        </div>}
        {error && <div className="error" role="alert">{error}</div>}
        <div className="bank-import-confirm">
          <span>
            {chosen.length}
            {" selected"}
            {document.closingBalance != null && <>{" · sold final "}<b>{money(document.closingBalance)}</b></>}
          </span>
          <button className="primary" disabled={saving || !chosen.length} onClick={save}>
            {saving ? "Se importă…" : "Importă tranzacțiile"}
          </button>
        </div>
      </div>
      {editing !== null && draft && <div className="nested-shade" onClick={() => setEditing(null)}>
        <section className="status-sheet bank-edit-sheet" role="dialog" aria-modal="true" aria-label="Edit payment" onClick={(e) => e.stopPropagation()}>
          <div className="handle" />
          <div className="bank-edit-heading">
            <h3>Payment details</h3>
            <button className="icon-button" aria-label="Close editor" onClick={() => setEditing(null)}>
              <X size={18} />
            </button>
          </div>
          <div className="two-col">
            <Field label="Data">
              <input type="date" value={draft.date} onChange={(e) => setDraft((s) => ({ ...s, date: e.target.value }))} />
            </Field>
            <Field label="Sumă EUR (+ / −)">
              <input type="number" step="0.01" value={draft.value} onChange={(e) => setDraft((s) => ({ ...s, value: e.target.value }))} />
            </Field>
          </div>
          <Field label="Expeditor / beneficiar">
            <input value={draft.counterparty || ""} onChange={(e) => setDraft((s) => ({ ...s, counterparty: e.target.value }))} />
          </Field>
          <Field label="Descriere">
            <textarea rows="3" value={draft.description} onChange={(e) => setDraft((s) => ({ ...s, description: e.target.value }))} />
          </Field>
          <Field label="Comunicare">
            <textarea rows="2" value={draft.communication || ""} onChange={(e) => setDraft((s) => ({ ...s, communication: e.target.value }))} />
          </Field>
          {editError && <div className="error" role="alert">{editError}</div>}
          <button className="primary" onClick={finishEdit}>Done</button>
        </section>
      </div>}
      {editAccount && <div className="nested-shade" onClick={() => setEditAccount(false)}>
        <section className="status-sheet" role="dialog" aria-modal="true" aria-label="Bank account" onClick={(e) => e.stopPropagation()}>
          <div className="handle" />
          <Field label="Cont bancar">
            <input value={accountDraft} onChange={(e) => setAccountDraft(e.target.value)} placeholder="Numele contului" />
          </Field>
          <button className="primary" disabled={!accountDraft.trim()} onClick={() => {
          setAccount(accountDraft.trim());
          setEditAccount(false);
        }}>
            Done
          </button>
        </section>
      </div>}
    </Modal>
    {original && <Modal title="ORIGINAL STATEMENT" wide={true} onClose={() => setOriginal(false)}>
      <PdfView url={document.url} />
    </Modal>}
  </>;
}
export {
  BankReview as default
};
