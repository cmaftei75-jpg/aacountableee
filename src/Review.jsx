import React, { useState, useEffect, useRef } from "react";
import { get, printedPositions } from "./storage.js";
import { FileText, ChevronRight, Plus, Trash2, Link, Check, Camera, Printer, ReceiptText, ChevronDown } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { Modal, Field, Accordion, Tip } from "./ui.jsx";
import { amounts, money, cents, categories, quarter, normalizeExpenseSign, settleExpense, today } from "./engine.js";
import { invoiceForSave } from "./document-review.js";
import RevenueDetails from "./RevenueDetails.jsx";
import { t, localeTag } from "./i18n.js";
function Review({ initial, records, onClose, onSave, onPreview, onDelete, onPrint, queueLeft = 0 }) {
  const [r, setR] = useState(() => settleExpense(normalizeExpenseSign(invoiceForSave(initial))));
  const [error, setError] = useState("");
  const [statusSheet, setStatusSheet] = useState(false);
  const [linked, setLinked] = useState([]);
  const [target, setTarget] = useState("");
  const [item, setItem] = useState(false);
  const [extra, setExtra] = useState("");
  const set = (k, v) => {
    touched.current = true;
    setR((s) => ({ ...s, [k]: v }));
  };
  const a = amounts(r), ai = !!r.confidence;
  const expense = r.kind === "expense", clearing = r.kind === "clearing", quote = r.kind === "quote", recurring = r.kind === "recurring";
  const revenueStyle = !expense && !clearing;
  const touched = useRef(false);
  const [showRevenuePayments, setShowRevenuePayments] = useState(false);
  const paidRevenue = records.filter((x) => x.kind === "revenue" && x.status === "paid" && /^\d{4}-\d{2}-\d{2}$/.test(x.paymentDate || "")).sort((a2, b) => b.paymentDate.localeCompare(a2.paymentDate));
  const selectedRevenue = paidRevenue.find((x) => x.id === r.paymentRevenueId);
  const autoMatchedRevenues = records.filter((x) => (r.paymentRevenueIds || []).includes(x.id));
  const formatPaymentDate = (value) => (new Date(value + "T00:00:00")).toLocaleDateString(localeTag(), { day: "numeric", month: "short", year: "numeric" });
  useEffect(() => {
    let alive = true;
    if (initial.kind !== "revenue" || !initial.fileId || initial.items?.length > 1) return;
    (async () => {
      try {
        const file = await get("files", initial.fileId);
        if (!file) return;
        const pos = await printedPositions(file);
        if (!alive || touched.current || !pos || pos.gross !== initial.gross) return;
        setR((prev) => ({ ...prev, items: pos.items.map((i) => ({ description: i.description, gross: i.gross, vatRate: i.vatRate })), description: "", netTotal: pos.netTotal, vatAmount: pos.vat, extractionReview: null }));
      } catch (e) {
      }
    })();
    return () => {
      alive = false;
    };
  }, [initial.id, initial.fileId]);
  function updateItems(items) {
    touched.current = true;
    const total = items.reduce((s, i) => s + (Number(i.gross) || 0), 0);
    setR((prev) => ({ ...prev, items, gross: total, description: items.map((i) => i.description).filter(Boolean).join(" · ") }));
  }
  function save(status) {
    const next = settleExpense(normalizeExpenseSign(invoiceForSave({ ...r, status: status || r.status })));
    if (!next.name.trim()) return setError("Please enter a " + (expense ? "supplier" : "client") + " name.");
    if (!next.date) return setError("Please enter the document date.");
    if (next.items?.some((i) => !i.description.trim() || !i.gross)) return setError("Complete each line item description and amount, or remove the empty item.");
    if (!Number.isFinite(next.gross) || next.gross === 0) return setError("Please enter a non-zero amount.");
    if (next.status === "paid" && !next.paymentDate) return setError("Enter the actual payment date. An invoice date is not proof of payment.");
    if (![0, 7, 19].includes(Number(next.vatRate))) return setError("Please verify the VAT rate.");
    if (next.taxTreatment === "foreign") return setError("Foreign VAT / reverse-charge needs professional review. Choose the confirmed domestic treatment before posting.");
    if (clearing) {
      const invoice = records.find((x) => x.id === target);
      if (!invoice) return setError("Select the exact invoice settled by this statement.");
      if (invoice.status === "paid") return setError("This invoice is already paid. No second settlement can be posted.");
      const offsets = records.filter((x) => linked.includes(x.id));
      if (Math.abs(invoice.gross - offsets.reduce((s, x) => s + x.gross, 0) - next.gross) > 1) return setError("Payout must equal invoice gross minus the selected existing offsets. Import missing commission/insurance invoices first.");
      if (!next.paymentDate) return setError("Enter the actual payout date.");
      next.invoiceId = target;
      next.expenseIds = linked;
      next.status = "paid";
    }
    onSave(next);
  }
  return <Modal title={clearing ? "REVIEW SETTLEMENT" : expense ? "REVIEW EXPENSE" : quote ? "CREATE QUOTE" : recurring ? "RECURRING INVOICE" : r.id && records.some((x) => x.id === r.id) ? "VIEW INVOICE" : "IMPORT INVOICE"} onClose={onClose} full={true} className={revenueStyle ? "revenue-review" : ""}>
    <div className="review-tools">
      <span className="eyebrow">
        {queueLeft ? "DOCUMENT " + (queueLeft + 1) + " IN REVIEW" : "DOCUMENT DETAILS"}
      </span>
      {r.fileId && <button className="text-button" onClick={() => onPreview(r)}>
        <FileText size={17} />
        {" Original document"}
      </button>}
    </div>
    {ai && <div className="ai-notice">
      {"✨ Extracted from your document "}
      <span>{r.confidence}% confidence · verify before saving</span>
    </div>}
    {r.extractionNotice && <div className="notice" role="status">{r.extractionNotice}</div>}
    {r.routingNotice && <div className="notice" role="status">{r.routingNotice}</div>}
    {r.extractionReview && <div className="notice" role="status">
      Using the invoice total and VAT rate shown below, not the uncertain AI line totals. This does not block saving. Your payment date is used exactly as entered; the original extraction remains attached for reference.
    </div>}
    {clearing && <div className="notice">
      RHD statements settle existing records. The payout creates neither additional revenue nor an expense.
    </div>}
    <div className="form-grid">
      {revenueStyle ? <RevenueDetails r={r} set={set} updateItems={updateItems} a={a} /> : <>
        {!expense && <Field label="Number" ai={ai}>
          <input value={r.number} onChange={(e) => set("number", e.target.value)} placeholder="Invoice number" />
        </Field>}
        <Field label={expense ? "Supplier name" : "Client"} ai={ai}>
          <input value={r.name} onChange={(e) => set("name", e.target.value)} placeholder={expense ? "Supplier’s legal name" : "Client’s legal name"} />
        </Field>
        {!expense && <div className="two-col">
          <Field label="Client address">
            <input value={r.clientAddress || ""} onChange={(e) => set("clientAddress", e.target.value)} placeholder="Street, postcode, city" />
          </Field>
          <Field label="Client VAT ID">
            <input value={r.clientVatId || ""} onChange={(e) => set("clientVatId", e.target.value)} placeholder="DE…" />
          </Field>
        </div>}
        <div className="two-col">
          <Field label="Date" ai={ai}>
            <input type="date" value={r.date} onChange={(e) => set("date", e.target.value)} />
          </Field>
          {!expense ? <Field label="Due date" ai={ai}>
            <input type="date" value={r.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
          </Field> : <Field label="Category" ai={ai}>
            <select value={r.category} onChange={(e) => {
            set("category", e.target.value);
            if (e.target.value === "Business Insurances") {
              set("vatRate", 0);
              set("taxTreatment", "insurance");
            }
          }}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>}
        </div>
      </>}
      {revenueStyle ? <Accordion title={"Amount & VAT"}>
        <Field label={clearing ? "Actual payout (gross)" : "Amount (gross)"} ai={ai}>
          <div className="amount-input">
            <span>€</span>
            <input type="number" step="0.01" readOnly={!!r.items?.length} value={r.gross === 0 ? "" : r.gross / 100} onChange={(e) => set("gross", cents(e.target.value))} placeholder="0.00" />
            {!clearing && <span className="vat-caption">{"VAT: "}{money(a.vat)}</span>}
          </div>
        </Field>
        {!clearing && <>
          <div className="section-caption">
            {"VAT rate on "}
            {expense ? "the expense" : "this invoice"}
            {" "}
            <Tip text="Brutto / 1,19 = Netto. Die Differenz ist 19 % Umsatzsteuer. Versicherungssteuer ist keine abziehbare Vorsteuer." />
          </div>
          <div className="vat-options">
            {[0, 7, 19].map((rate) => <button key={rate} className={Number(r.vatRate) === rate ? "selected" : ""} onClick={() => {
              set("vatRate", rate);
              if (rate) set("taxTreatment", "standard");
            }}>
              {rate > 0 ? "\u{1F1E9}\u{1F1EA} " : ""}
              {rate}
              %
            </button>)}
            <button className={r.taxTreatment === "foreign" ? "selected" : ""} onClick={() => {
              set("taxTreatment", "foreign");
              set("vatRate", 0);
            }}>
              🌐 Foreign VAT
            </button>
          </div>
          {Number(r.vatRate) === 0 && <Field label="Why is there no VAT?">
            <select value={r.taxTreatment} onChange={(e) => set("taxTreatment", e.target.value)}>
              <option value="standard">Select tax treatment</option>
              <option value="insurance">Insurance tax · no Vorsteuer</option>
              <option value="exempt">Exempt or not taxable</option>
              <option value="small-business">Small business · §19 UStG</option>
              <option value="foreign">Foreign VAT · expert review</option>
            </select>
          </Field>}
          {r.taxTreatment === "insurance" && <div className="notice">
            19% Versicherungssteuer is not Umsatzsteuer. Vorsteuer: €0.00; the full business share is an operating cost.
          </div>}
          {expense ? <>
            <Field label="Professional use" hint={"Deductible cost: " + money(a.deductible)}>
              <div className="suffix-input">
                <input type="number" min="0" max="100" value={r.professionalUse} onChange={(e) => set("professionalUse", Math.min(100, Math.max(0, Number(e.target.value))))} />
                <span>%</span>
              </div>
            </Field>
          </> : <div className="totals-box">
            <div><span>Total excl. VAT</span><b>{money(a.net)}</b></div>
            <div><span>VAT</span><b>{money(a.vat)}</b></div>
            <div className="grand-total"><span>Amount Due</span><b>{money(a.gross)}</b></div>
          </div>}
        </>}
      </Accordion> : <>
        <Field label={clearing ? "Actual payout (gross)" : "Amount (gross)"} ai={ai}>
          <div className="amount-input">
            <span>€</span>
            <input type="number" step="0.01" readOnly={!!r.items?.length} value={r.gross === 0 ? "" : r.gross / 100} onChange={(e) => set("gross", cents(e.target.value))} placeholder="0.00" />
            {!clearing && <span className="vat-caption">{"VAT: "}{money(a.vat)}</span>}
          </div>
        </Field>
        {!clearing && <>
          <div className="section-caption">
            {"VAT rate on "}
            {expense ? "the expense" : "this invoice"}
            {" "}
            <Tip text="Brutto / 1,19 = Netto. Die Differenz ist 19 % Umsatzsteuer. Versicherungssteuer ist keine abziehbare Vorsteuer." />
          </div>
          <div className="vat-options">
            {[0, 7, 19].map((rate) => <button key={rate} className={Number(r.vatRate) === rate ? "selected" : ""} onClick={() => {
              set("vatRate", rate);
              if (rate) set("taxTreatment", "standard");
            }}>
              {rate > 0 ? "\u{1F1E9}\u{1F1EA} " : ""}
              {rate}
              %
            </button>)}
            <button className={r.taxTreatment === "foreign" ? "selected" : ""} onClick={() => {
              set("taxTreatment", "foreign");
              set("vatRate", 0);
            }}>
              🌐 Foreign VAT
            </button>
          </div>
          {Number(r.vatRate) === 0 && <Field label="Why is there no VAT?">
            <select value={r.taxTreatment} onChange={(e) => set("taxTreatment", e.target.value)}>
              <option value="standard">Select tax treatment</option>
              <option value="insurance">Insurance tax · no Vorsteuer</option>
              <option value="exempt">Exempt or not taxable</option>
              <option value="small-business">Small business · §19 UStG</option>
              <option value="foreign">Foreign VAT · expert review</option>
            </select>
          </Field>}
          {r.taxTreatment === "insurance" && <div className="notice">
            19% Versicherungssteuer is not Umsatzsteuer. Vorsteuer: €0.00; the full business share is an operating cost.
          </div>}
          {expense ? <>
            <Field label="Professional use" hint={"Deductible cost: " + money(a.deductible)}>
              <div className="suffix-input">
                <input type="number" min="0" max="100" value={r.professionalUse} onChange={(e) => set("professionalUse", Math.min(100, Math.max(0, Number(e.target.value))))} />
                <span>%</span>
              </div>
            </Field>
          </> : <div className="totals-box">
            <div><span>Total excl. VAT</span><b>{money(a.net)}</b></div>
            <div><span>VAT</span><b>{money(a.vat)}</b></div>
            <div className="grand-total"><span>Amount Due</span><b>{money(a.gross)}</b></div>
          </div>}
        </>}
      </>}
      {clearing && <>
        <Field label="Invoice being settled">
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Select an unpaid invoice</option>
            {records.filter((x) => x.kind === "revenue" && x.status !== "paid").map((x) => <option key={x.id} value={x.id}>{x.number}{" · "}{x.name}{" · "}{money(x.gross)}</option>)}
          </select>
        </Field>
        <div className="section-caption">Existing commission / insurance offsets</div>
        {records.filter((x) => x.kind === "expense" && x.status !== "paid").map((x) => <label key={x.id} className="check-row">
          <input type="checkbox" checked={linked.includes(x.id)} onChange={(e) => setLinked(e.target.checked ? [...linked, x.id] : linked.filter((id) => id !== x.id))} />
          <span>{x.name}</span>
          <b>{money(x.gross)}</b>
        </label>)}
      </>}
      <Accordion title="Payment information" defaultOpen={clearing || r.status === "paid"}>
        {!expense && <Field label="Payment status">
          <select value={r.status} onChange={(e) => set("status", e.target.value)}>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
            {!expense && <option value="draft">Draft</option>}
          </select>
        </Field>}
        <Field label="Payment date" ai={ai && !!r.paymentDate} hint={expense ? "Actual payment / offset date for cash-basis EÜR." : "Actual receipt in your bank account. Determines output VAT under Istversteuerung."}>
          <input type="date" value={r.paymentDate} onChange={(e) => {
          set("paymentDate", e.target.value);
          set("paymentRevenueId", "");
          set("paymentRevenueIds", []);
          set("paymentMatchSource", "manual");
          set("paymentMatchStatus", "date-manual");
        }} />
        </Field>
        {expense && <div className="revenue-payment-picker">
          <button type="button" className="revenue-payment-toggle" aria-expanded={showRevenuePayments} onClick={() => setShowRevenuePayments((v) => !v)}>
            <ReceiptText size={15} />
            <span>{t(showRevenuePayments ? "Hide invoice list" : "Choose from paid invoices")}</span>
            <ChevronDown size={15} className={showRevenuePayments ? "is-open" : ""} />
          </button>
          {selectedRevenue && r.paymentMatchSource !== "auto" && <small className="revenue-payment-selected">
            {t("Selected invoice:")}
            {" "}
            {selectedRevenue.number ? `#${selectedRevenue.number} · ` : ""}
            {selectedRevenue.name}
            {" · "}
            {formatPaymentDate(selectedRevenue.paymentDate)}
          </small>}
          {r.paymentMatchSource === "auto" && r.paymentMatchStatus === "matched" && <small className="revenue-payment-selected">
            {t("Auto-matched to revenue:")}
            {" "}
            {autoMatchedRevenues.map((x) => x.number || x.name).join(", ")}
            {" · "}
            {t("Payment date copied automatically.")}
          </small>}
          {r.paymentMatchSource === "auto" && r.paymentMatchStatus === "date-ambiguous" && <small className="revenue-payment-warning">
            {autoMatchedRevenues.map((x) => x.number || x.name).join(", ")}
            {" — "}
            {t("Matches found, but payment dates differ. Please verify.")}
          </small>}
          {r.paymentMatchSource === "auto" && r.paymentMatchStatus === "matched-unpaid" && <small className="revenue-payment-warning">
            {autoMatchedRevenues.map((x) => x.number || x.name).join(", ")}
            {" — "}
            {t("Matched revenue is not marked paid yet.")}
          </small>}
          {r.paymentMatchSource === "auto" && r.paymentMatchStatus === "unmatched" && <small className="revenue-payment-warning">
            {t("No matching revenue invoice found. Please check the trip or plate details.")}
          </small>}
          {showRevenuePayments && <div className="revenue-payment-list">
            {paidRevenue.length ? paidRevenue.map((invoice) => <button key={invoice.id} type="button" className={"revenue-payment-option " + (r.paymentRevenueId === invoice.id ? "chosen" : "")} onClick={() => {
            set("paymentDate", invoice.paymentDate);
            set("paymentRevenueId", invoice.id);
            set("paymentRevenueIds", [invoice.id]);
            set("paymentMatchSource", "manual");
            set("paymentMatchStatus", "matched");
            setShowRevenuePayments(false);
          }}>
              <span className="revenue-payment-info">
                <b>{invoice.number ? `#${invoice.number} · ` : ""}{invoice.name || t("Invoice")}</b>
                <small>{formatPaymentDate(invoice.paymentDate)}</small>
              </span>
              <strong>{money(invoice.gross)}</strong>
            </button>) : <p className="revenue-payment-empty">{t("No paid revenue invoices with a payment date yet.")}</p>}
          </div>}
        </div>}
        <Field label="Payment reference (optional)">
          <input value={r.paymentReference || ""} onChange={(e) => set("paymentReference", e.target.value)} placeholder="No payment linked" />
        </Field>
      </Accordion>
      <Accordion title="Additional details">
        {revenueStyle && <button className="text-button" onClick={() => onPrint(r)}>
          <Printer size={15} />
          {" Print / download invoice PDF"}
        </button>}
        {revenueStyle && <div className="two-col">
          <Field label="Client address">
            <input value={r.clientAddress || ""} onChange={(e) => set("clientAddress", e.target.value)} placeholder="Street, postcode, city" />
          </Field>
          <Field label="Client VAT ID">
            <input value={r.clientVatId || ""} onChange={(e) => set("clientVatId", e.target.value)} placeholder="DE…" />
          </Field>
        </div>}
        <div className="two-col">
          <Field label="Delivery / service date">
            <input type="date" value={r.deliveryDate} onChange={(e) => set("deliveryDate", e.target.value)} />
          </Field>
          <Field label="VAT entitlement date" hint="Expense: invoice received and service supplied; prepayments need payment.">
            <input type="date" value={r.vatDate || r.date} onChange={(e) => set("vatDate", e.target.value)} />
          </Field>
        </div>
        <div className="two-col">
          {[["tripId", "Fahrt #"], ["unitId", "Unit-ID"], ["plate", "Kennzeichen"], ["route", "Route"], ["km", "Distance (km)"]].map(([key, label]) => <Field key={key} label={label} ai={ai}>
            <input value={r[key] || ""} onChange={(e) => set(key, e.target.value)} />
          </Field>)}
        </div>
        <Field label={"Tags, notes & order reference"}>
          <textarea value={r.notes} onChange={(e) => set("notes", e.target.value)} rows="3" />
        </Field>
        {recurring && <Field label="Next reminder date" hint="A reminder is shown in this browser, not automatically sent to clients.">
          <input type="date" value={r.nextDate || ""} onChange={(e) => set("nextDate", e.target.value)} />
        </Field>}
      </Accordion>
      {error && <div role="alert" className="error">{error}</div>}
      <div className="sticky-save">
        <button className="primary" onClick={() => {
        if (!expense && !clearing && !quote && !recurring && !records.some((x) => x.id === r.id)) {
          setError("");
          setStatusSheet(true);
        } else save();
      }}>
          {clearing ? "Reconcile payout" : queueLeft ? "Save & review next" : revenueStyle ? records.some((x) => x.id === r.id) ? "Save invoice" : "Import invoice" : "Save"}
        </button>
      </div>
      {records.some((x) => x.id === r.id) && <button className="delete-button" onClick={() => {
        if (confirm("Delete this record? This changes your tax totals.")) onDelete(r.id);
      }}>
        <Trash2 size={17} />
        {" Delete record"}
      </button>}
    </div>
    {statusSheet && <div className="nested-shade" onClick={() => setStatusSheet(false)}>
      <div className="status-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="handle" />
        <h3>Where’s this invoice at?</h3>
        {[["paid", "Sent and paid, happy me ☀️"], ["unpaid", "Sent to client but not yet paid"], ["draft", "Not sent yet to my client"]].map(([s, label]) => <button key={s} className={"status-option " + (r.status === s ? "chosen" : "")} onClick={() => {
        touched.current = true;
        setR((prev) => ({ ...prev, status: s, ...s === "paid" ? { paymentDate: prev.paymentDate || today() } : {} }));
      }}>
          {label}
          {r.status === s ? <Check size={18} /> : <ChevronRight size={18} />}
        </button>)}
        {r.status === "paid" && <Field label="Actual payment date">
          <input type="date" value={r.paymentDate} onChange={(e) => set("paymentDate", e.target.value)} />
        </Field>}
        {error && <p className="error">{error}</p>}
        <button className="primary" onClick={() => save(r.status)}>Save invoice</button>
      </div>
    </div>}
  </Modal>;
}
export {
  Review as default
};
