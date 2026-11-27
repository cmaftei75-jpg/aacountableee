import React, { useState } from "react";
import { Menu, Search, Upload, ChevronDown, ChevronRight, ArrowLeft, ArrowDownLeft, ArrowUpRight, X, ReceiptText, HandCoins, PiggyBank, Wallet, FileText, UserRound, MessagesSquare, BookOpen, PenLine, Check, Link, Trash2 } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { money, taxReserve } from "./engine.js";
import { paymentName, paymentLabel, availablePaymentRecords } from "./bank-actions.js";
const fmt = (d) => d ? (new Date(d + "T12:00:00")).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Date missing";
function BankView({ transactions, balances = [], accountFilter, onAccounts, onImport, onMenu, onPayment, onDelete, reserve }) {
  const [search, setSearch] = useState(""), [searching, setSearching] = useState(false), [onlyMissing, setOnlyMissing] = useState(false), [showReserve, setShowReserve] = useState(true);
  const accountRows = transactions.filter((t) => accountFilter === "All bank accounts" || t.account === accountFilter), balance = accountRows.reduce((s, t) => s + t.amount, 0), missing = accountRows.filter((t) => !t.classification).length;
  const latest = [...new Map(balances.filter((b) => accountFilter === "All bank accounts" || b.account === accountFilter).sort((a, b) => a.date.localeCompare(b.date)).map((b) => [b.account, b])).values()], closing = latest.length ? latest.reduce((s, b) => s + b.closing, 0) : null, closingDate = latest.map((b) => b.date).sort().pop();
  const rows = accountRows.filter((t) => (!onlyMissing || !t.classification) && (!search || [paymentName(t), t.description, t.communication, t.date, t.amount / 100].join(" ").toLowerCase().includes(search.toLowerCase()))).sort((a, b) => b.date.localeCompare(a.date));
  return <>
    <header className="bank-hero">
      <div className="bank-topbar">
        <button className="icon-button" aria-label="Open menu" onClick={onMenu}><Menu size={23} /></button>
        <span className="bank-pages"><i /><i /></span>
        <button className="icon-button" aria-label="Import bank statement" onClick={onImport}>
          <Upload size={21} />
        </button>
        <button className="icon-button" aria-label="Search payments" onClick={() => setSearching(!searching)}>
          <Search size={23} />
        </button>
      </div>
      <div className="bank-account">
        <button onClick={onAccounts}>{"External account "}<ChevronDown size={12} /></button>
        <p>{accountFilter === "All bank accounts" ? "All bank accounts" : accountFilter}</p>
        <strong>{closing === null ? "—" : money(closing)}</strong>
        <span>Total available after estimated taxes</span>
        <b>{closing === null ? "—" : money(closing - reserve)}</b>
        <small>{closingDate ? "Sold la " + fmt(closingDate) : "Importă extrasul lunii"}</small>
      </div>
      <PiggyBank className="bank-pig" size={49} strokeWidth={1.4} />
    </header>
    <div className="bank-content">
      {showReserve && <div className="bank-future">
        <span>
          {"Future taxes to pay "}
          <button className="icon-button" aria-label="Hide tax reserve" onClick={() => setShowReserve(false)}>
            <X size={17} />
          </button>
        </span>
        <strong>{money(reserve)}</strong>
      </div>}
      <div className="bank-list-title">
        <span><b>{accountRows.length}</b>{" Bank payments"}</span>
        <button className={onlyMissing ? "selected" : ""} onClick={() => setOnlyMissing(!onlyMissing)}>
          {onlyMissing ? "Show all payments" : "Classify " + missing + " payments"}
        </button>
      </div>
      {transactions.length > 0 && <div className="bank-delete-toolbar">
        <button onClick={onDelete}><Trash2 size={14} />{" Șterge tranzacții"}</button>
      </div>}
      {searching && <input className="bank-search" autoFocus={true} placeholder="Search bank payments" value={search} onChange={(e) => setSearch(e.target.value)} />}
      <div className="bank-payments">
        {rows.map((t) => <button key={t.id} className="bank-payment" onClick={() => onPayment(t)}>
          <span className="bank-payment-icon">
            {t.amount < 0 ? <ArrowUpRight size={21} /> : <ArrowDownLeft size={21} />}
          </span>
          <span className="bank-payment-body">
            <span className="bank-payment-top">
              <b>{paymentName(t)}</b>
              <strong>{money(t.amount)}</strong>
            </span>
            <small>
              {t.communication || (t.counterparty || t.name ? t.description : "") || "No communication"}
            </small>
            <span className="bank-payment-bottom">
              <time>{fmt(t.date)}</time>
              <span className={t.classification ? "bank-classified" : "bank-missing"}>{paymentLabel(t)}</span>
            </span>
          </span>
        </button>)}
      </div>
      {!rows.length && <div className="bank-empty">
        {!transactions.length ? <button className="primary" onClick={onImport}><Upload size={17} />{" Import CSV / PDF"}</button> : "No payments match this view."}
      </div>}
    </div>
  </>;
}
function Choice({ icon: Icon = ReceiptText, title, description, onClick }) {
  return <button className="bank-choice" onClick={onClick}>
    <Icon size={23} />
    <span><b>{title}</b>{description && <small>{description}</small>}</span>
    <ChevronRight size={19} />
  </button>;
}
function BankPayment({ transaction: t, records, transactions, onClose, onClassify, onLink, onCreate, onOpenRecord, onOriginal, onUnlink }) {
  const [page, setPage] = useState("classify"), [error, setError] = useState("");
  const incoming = t.amount >= 0, linked = records.find((r) => r.id === t.recordId), matches = availablePaymentRecords(t, records, transactions);
  const go = (p) => {
    setError("");
    setPage(p);
  };
  const select = (key, label) => onClassify(t, key, label);
  const create = (type) => onCreate(t, type);
  const names = { professional: incoming ? "Professional income" : "Professional expense", other: "Which type of payment?", nonprofessional: "Which type of payment?", existing: "Link an existing document", refund: incoming ? "A refund for a purchase" : "A refund for a sale" };
  const optionsOther = [["vat", "VAT payment / refund"], ["loan", "Loan"], ["capital", "Capital deposit / withdrawal"], ["transfer", "Transfer between own accounts"], ["other", "Other"]];
  const optionsNon = [["realestate", "Income from real estate activities"], ["financial", "Financial income (e.g. dividends, interests)"], ["miscellaneous", "Income from miscellaneous activities"], ["nonprofessional", "Other"]];
  return <div className="bank-payment-shade" onClick={onClose}>
    <section className={"bank-payment-sheet " + (page === "details" ? "show-details" : "")} role="dialog" aria-modal="true" aria-label="Bank payment" onClick={(e) => e.stopPropagation()}>
      {page === "details" ? <>
        <header className="bank-detail-header">
          <button className="icon-button" aria-label="Back" onClick={() => go("classify")}>
            <ArrowLeft size={22} />
          </button>
          <b>VIEW PAYMENT</b>
          <button className="icon-button" aria-label="Close" onClick={onClose}><X size={19} /></button>
        </header>
        <div className="bank-detail-body">
          <div className="bank-owner"><span>{paymentName(t).slice(0, 1)}</span><b>{paymentName(t)}</b></div>
          <h2>{money(t.amount)}</h2>
          <div className="bank-detail-date">
            <time>{fmt(t.date)}</time>
            <span className="bank-classified">Imported</span>
          </div>
          <h3>Payment information</h3>
          <div className="bank-info-row">
            <ArrowUpRight size={22} />
            <div><small>Payment type</small><b>{t.paymentType || "Bank transfer"}</b></div>
          </div>
          <div className="bank-info-row">
            <MessagesSquare size={22} />
            <div>
              <small>Communication</small>
              <b>{t.communication || t.description || "No communication"}</b>
            </div>
          </div>
          <h3>{incoming ? "Sender" : "Recipient"}</h3>
          <div className="bank-info-row">
            <UserRound size={22} />
            <div><small>Account owner</small><b>{paymentName(t)}</b><small>{t.account}</small></div>
          </div>
          <h3>Accounting details</h3>
          <button className="bank-info-row bank-info-button" onClick={() => go("classify")}>
            <BookOpen size={22} />
            <div>
              <small>Classification</small>
              <b className={!t.classification ? "bank-missing-text" : ""}>
                {t.classification ? paymentLabel(t) : "Missing"}
              </b>
            </div>
            <PenLine size={17} />
          </button>
          {linked && <button className="secondary" onClick={() => onOpenRecord(linked)}>
            <FileText size={16} />
            {" Open linked document"}
          </button>}
          {t.fileId && <button className="secondary" onClick={() => onOriginal(t)}>
            <FileText size={16} />
            {" Original statement"}
          </button>}
        </div>
      </> : <>
        <div className="bank-payment-summary">
          <div className="bank-payment-summary-head">
            <span>PAYMENT</span>
            <button onClick={() => go("details")}>Show details</button>
            <button aria-label="Close" onClick={onClose}><X size={18} /></button>
          </div>
          <div className="bank-payment-summary-name">
            <b>{paymentName(t)}</b>
            <strong className={incoming ? "positive" : ""}>{money(t.amount)}</strong>
          </div>
          <div className="bank-payment-summary-name muted">
            <span>{t.paymentType || "Bank transfer"}</span>
            <time>{fmt(t.date)}</time>
          </div>
          {(t.communication || t.description) && <p>{t.communication || t.description}<small>Communication</small></p>}
        </div>
        <div className="bank-classification-head">
          <button className="icon-button" aria-label="Back" onClick={() => page === "classify" ? onClose() : go("classify")}>
            <ArrowLeft size={18} />
          </button>
          <h3>{page === "classify" ? "How should we classify this bank payment?" : names[page]}</h3>
        </div>
        <div className="bank-classification-options">
          {linked ? <div className="bank-linked">
            <Check size={22} />
            <b>{paymentLabel(t)}</b>
            <p>{linked.name}{" · "}{linked.number}{" · "}{money(linked.gross)}</p>
            <button className="primary" onClick={() => onOpenRecord(linked)}>Open linked document</button>
            <button className="secondary" onClick={() => {
          if (confirm("Unlink this payment? The document stays in your ledger with its current payment status.")) {
            onUnlink(t);
            onClose();
          }
        }}>
              Unlink payment
            </button>
          </div> : <>
            {page === "classify" && <>
              {t.classification && <div className="bank-current">{"Current classification: "}<b>{paymentLabel(t)}</b></div>}
              {matches.length > 0 ? <div className="bank-guess">
                <span>✧ Matching document</span>
                <h4>{matches[0].name}</h4>
                <p>{matches[0].number}{" · "}{money(matches[0].gross)}</p>
                <button onClick={() => go("existing")}>Review match</button>
              </div> : <div className="bank-guess">
                <span>✧ Review before posting</span>
                <h4>{"Create a new "}{incoming ? "invoice" : "expense"}</h4>
                <p>{incoming ? "Invoice" : "Expense"}{" date: "}<b>{fmt(t.date)}</b></p>
                <p>{"Amount: "}<b>{money(Math.abs(t.amount))}</b></p>
                <p>{"VAT and category: "}<b>To verify</b></p>
                <button onClick={() => create(incoming ? "revenue" : "expense")}>Review</button>
              </div>}
              <Choice title={incoming ? "A professional income" : "A professional expense"} icon={incoming ? HandCoins : ReceiptText} description={incoming ? "Income you get from your clients for your goods & services, through invoices or other means." : "Expenses which you make for your professional activity."} onClick={() => go("professional")} />
              <Choice title="Other" icon={PiggyBank} description="VAT, loans, capital deposit and other cash movements linked to your professional activity." onClick={() => go("other")} />
              {incoming && <Choice title="A non-professional income" icon={HandCoins} description="Revenue from dividends, real estate and sources other than your professional activity." onClick={() => go("nonprofessional")} />}
              <Choice title="Credit card reimbursement" icon={Wallet} onClick={() => select("card")} />
              <Choice title={incoming ? "A refund for a purchase" : "A refund for a sale"} icon={ReceiptText} description={incoming ? "A supplier reimburses you for a purchase." : "You reimburse a client for a sale."} onClick={() => go("refund")} />
              <Choice title="A personal payment" icon={UserRound} description="A personal transfer or payment that should not count toward your business taxes." onClick={() => select("private")} />
            </>}
            {page === "professional" && <>
              <Choice title="Link an existing document" icon={Link} description="Match this payment without creating a duplicate entry." onClick={() => go("existing")} />
              {incoming ? <>
                <Choice title="Revenue from a sales invoice" description="Income from invoicing your clients for services or goods." onClick={() => create("revenue")} />
                <Choice title="Revenue with a receipt" description="Income documented by a receipt instead of a formal invoice." onClick={() => create("receipt")} />
                <Choice title="Revenue without invoice nor receipt" description="Review the amount and tax treatment before saving." onClick={() => create("no-receipt")} />
              </> : <Choice title="Create a new expense" description="Review supplier, VAT and professional use before saving." onClick={() => create("expense")} />}
            </>}
            {page === "existing" && <>
              <div className="bank-class-note">
                Only exact gross matches. For an RHD net payout, link its reconciled clearing statement; do not create a second revenue.
              </div>
              {matches.map((r) => <Choice key={r.id} title={r.name + " · " + (r.number || r.kind)} description={money(r.gross) + " · " + r.date} onClick={() => {
            const msg = onLink(t, r);
            if (msg) setError(msg);
          }} />)}
              {!matches.length && <p className="bank-class-note">No matching document. Import the invoice or settlement first.</p>}
            </>}
            {page === "other" && <>
              <p className="bank-class-note">
                Classification only. VAT payments and annual EÜR adjustments must be reviewed separately; no tax entry is created automatically.
              </p>
              {optionsOther.map(([key, label]) => <Choice key={key} title={label} onClick={() => select(key, label)} />)}
            </>}
            {page === "nonprofessional" && <>
              <p className="bank-class-note">
                Kept separate from business profit and VAT. Personal income tax may still apply.
              </p>
              {optionsNon.map(([key, label]) => <Choice key={key} title={label} onClick={() => select(key, label)} />)}
            </>}
            {page === "refund" && <>
              <Choice title="Link an existing credit note" description="Use the original supplier or customer credit document." onClick={() => go("existing")} />
              <Choice title="Create a credit note entry" description="Verify the original invoice, VAT and refunded amount before saving." onClick={() => create(incoming ? "supplier-credit" : "customer-credit")} />
            </>}
          </>}
          {error && <div className="error">{error}</div>}
        </div>
      </>}
    </section>
  </div>;
}
export {
  BankPayment,
  BankView
};
