import React, { useState } from "react";
import { Hash, ContactRound, CalendarDays, List, Pencil, Plus, Trash2, Check } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { Field } from "./ui.jsx";
import { money, cents } from "./engine.js";
function RevenueDetails({ r, set, updateItems, a }) {
  const [editing, setEditing] = useState(null);
  const lines = r.items || [];
  const descriptionParts = (text) => {
    const value = String(text || "Service description");
    const at = value.indexOf("Kennzeichen:");
    return at < 0 ? [value, ""] : [value.slice(0, at).trim(), value.slice(at).trim()];
  };
  const change = (index, patch) => updateItems(lines.map((line, j) => j === index ? { ...line, ...patch } : line));
  return <section className="revenue-paper" aria-label="Invoice details">
    <div className="revenue-detail-row">
      <Hash size={24} />
      <Field label="Number">
        <input value={r.number} onChange={(e) => set("number", e.target.value)} placeholder="Invoice number" />
      </Field>
    </div>
    <div className="revenue-detail-row">
      <ContactRound size={23} />
      <Field label="Client">
        <input value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Client name" />
      </Field>
    </div>
    <div className="revenue-dates">
      <div className="revenue-detail-row">
        <CalendarDays size={23} />
        <Field label="Date">
          <input type="date" value={r.date} onChange={(e) => set("date", e.target.value)} />
        </Field>
      </div>
      <Field label="Due date">
        <input type="date" value={r.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
      </Field>
    </div>
    <div className="revenue-detail-row revenue-items-section">
      <List size={23} />
      <div className="revenue-items-content">
        <div className="revenue-section-label">Items</div>
        {lines.length > 0 ? lines.map((line, index) => <div key={index} className="revenue-item">
          <div className="revenue-item-summary">
            <div className="revenue-item-description">
              {descriptionParts(line.description)[0]}
              {descriptionParts(line.description)[1] && <details className="revenue-trip-details">
                <summary>Detalii vehicul și predare</summary>
                <span>{descriptionParts(line.description)[1]}</span>
              </details>}
              <small>Sales of services</small>
            </div>
            <div className="revenue-item-amount">
              <span>{money(line.gross)}</span>
              <small>
                {"VAT: "}
                {money(line.gross - Math.round(line.gross / (1 + Number(line.vatRate) / 100)))}
              </small>
            </div>
            <button className="revenue-edit" aria-label={"Edit item " + (index + 1)} onClick={() => setEditing(editing === index ? null : index)}>
              {editing === index ? <Check size={17} /> : <Pencil size={16} />}
            </button>
          </div>
          {editing === index && <div className="revenue-item-editor">
            <Field label={"Item " + (index + 1)}>
              <textarea rows={4} value={line.description} placeholder="Service description" onChange={(e) => change(index, { description: e.target.value })} />
            </Field>
            <div className="two-col">
              <Field label="Gross EUR">
                <input type="number" step="0.01" value={line.gross / 100} onChange={(e) => change(index, { gross: cents(e.target.value) })} />
              </Field>
              <Field label="VAT rate">
                <select value={line.vatRate} onChange={(e) => change(index, { vatRate: Number(e.target.value) })}>
                  {[0, 7, 19].map((v) => <option key={v} value={v}>{v}%</option>)}
                </select>
              </Field>
            </div>
            <button className="text-button" onClick={() => {
              updateItems(lines.filter((_, j) => j !== index));
              setEditing(null);
            }}>
              <Trash2 size={14} />
              {" Remove item"}
            </button>
            <button className="text-button revenue-done" onClick={() => setEditing(null)}>
              {"Done "}
              <Check size={15} />
            </button>
          </div>}
        </div>) : <Field label="Description">
          <textarea rows={4} value={r.description} onChange={(e) => set("description", e.target.value)} placeholder="Service description, Fahrt #, route, km…" />
        </Field>}
        <div className="revenue-invoice-totals">
          <div><span>Total excl. VAT</span><strong>{money(a.net)}</strong></div>
          <div><span>VAT</span><strong>{money(a.vat)}</strong></div>
          <div className="revenue-amount-due"><span>Amount Due</span><strong>{money(a.gross)}</strong></div>
        </div>
      </div>
    </div>
    <button className="text-button revenue-add-item" onClick={() => {
      const next = [...lines.length ? lines : [{ description: r.description, gross: r.gross, vatRate: r.vatRate }], { description: "", gross: 0, vatRate: 19 }];
      updateItems(next);
      setEditing(next.length - 1);
    }}>
      <Plus size={15} />
      {" Add another item"}
    </button>
  </section>;
}
export {
  RevenueDetails as default
};
