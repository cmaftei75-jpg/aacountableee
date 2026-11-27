import React, { useState } from "react";
import { Trash2 } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { Modal, Field } from "./ui.jsx";
const label = (m) => (new Date(m + "-01T12:00:00")).toLocaleDateString("ro-RO", { month: "long", year: "numeric" });
function BankDelete({ transactions, onClose, onDelete }) {
  const months = [...new Set(transactions.map((t) => String(t.date || "").slice(0, 7)).filter((m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)))].sort().reverse();
  const [month, setMonth] = useState(months[0] || ""), [confirming, setConfirming] = useState(null);
  const count = month ? transactions.filter((t) => String(t.date || "").startsWith(month + "-")).length : 0;
  const selectedCount = confirming === "all" ? transactions.length : count;
  function confirmDelete() {
    onDelete(confirming === "all" ? null : month);
    onClose();
  }
  return <Modal title="ȘTERGE TRANZACȚII" onClose={onClose}>
    <div className="bank-delete-content">
      {confirming ? <>
        <h3>{"Ștergi "}{selectedCount}{" "}{selectedCount === 1 ? "tranzacție" : "tranzacții"}?</h3>
        <p>
          {confirming === "all" ? "Toate tranzacțiile bancare, din toate conturile." : "Tranzacțiile din " + label(month) + ", din toate conturile."}
          {" Acțiunea nu poate fi anulată."}
        </p>
        <p>
          Facturile din Expenses și Revenues rămân păstrate, cu starea de plată actuală. Legăturile cu tranzacțiile șterse vor fi eliminate.
        </p>
        <button className="primary bank-destructive" onClick={confirmDelete}>
          <Trash2 size={16} />
          {" Confirmă ștergerea"}
        </button>
        <button className="secondary" onClick={() => setConfirming(null)}>Înapoi</button>
      </> : <>
        <p>Șterge doar tranzacțiile bancare. Facturile și cheltuielile din contabilitate nu se șterg.</p>
        <Field label="Luna și anul">
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{label(m)}</option>)}
          </select>
        </Field>
        <button className="secondary bank-delete-month" disabled={!count} onClick={() => setConfirming("month")}>
          <Trash2 size={16} />
          {" Șterge luna selectată ("}
          {count}
          )
        </button>
        <button className="primary bank-destructive" disabled={!transactions.length} onClick={() => setConfirming("all")}>
          <Trash2 size={16} />
          {" Șterge toate tranzacțiile ("}
          {transactions.length}
          )
        </button>
        <small>
          Ambele opțiuni se aplică tuturor conturilor bancare, indiferent de filtrul sau căutarea din listă.
        </small>
      </>}
    </div>
  </Modal>;
}
export {
  BankDelete as default
};
