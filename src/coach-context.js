// Read-only facts handed to the Claude assistant with every question.
// Every figure is computed with the app's own functions (engine.js) or with the exact
// expressions BankView.jsx uses, so Claude answers from the same numbers the screens show.
import {totals,taxReserve,incomeTax} from './engine.js';

export function bankSnapshot(transactions,balances,summary,accountFilter='All bank accounts'){
 // Same expressions as BankView.jsx (balance header) and app.jsx (reserve passed to BankView).
 const accountRows=transactions.filter(t=>accountFilter==='All bank accounts'||t.account===accountFilter);
 const latest=[...new Map(balances.filter(b=>accountFilter==='All bank accounts'||b.account===accountFilter).sort((a,b)=>a.date.localeCompare(b.date)).map(b=>[b.account,b])).values()];
 const closing=latest.length?latest.reduce((s,b)=>s+b.closing,0):null;
 const closingDate=latest.map(b=>b.date).sort().pop()||'';
 const futureTaxesToPay=taxReserve(summary.cash)+Math.max(0,summary.vat);
 return {
  accountFilter,
  statementClosingBalance:closing,
  statementClosingDate:closingDate,
  availableAfterEstimatedTaxes:closing===null?null:closing-futureTaxesToPay,
  futureTaxesToPay,
  latestBalancePerAccount:latest,
  importedTransactionsSum:accountRows.reduce((s,t)=>s+t.amount,0),
  importedTransactions:accountRows.length,
  unclassifiedTransactions:accountRows.filter(t=>!t.classification).length,
  accounts:[...new Set(transactions.map(t=>t.account))]
 };
}

export function coachFacts({records,transactions,balances,year,accountFilter}){
 const summary=totals(records,year);
 return {
  today:new Date().toISOString().slice(0,10),
  selectedYear:year,
  amountsUnit:'EURO CENTS (integer). Divide by 100 for euros.',
  yearSummary:summary,
  vatByQuarter:[1,2,3,4].map(q=>{const t=totals(records,year,q);return {quarter:q,kz81_net19Received:t.paidNet19,kz86_net7Received:t.paidNet7,outputVat:t.output,kz66_inputVat:t.input,kz83_vatPayableOrRefund:t.vat};}),
  homeTaxReserve_21_07pct:taxReserve(summary.cash),
  projectedIncomeTaxIllustrative:year===2026?incomeTax(summary.cashProfit):0,
  bank:bankSnapshot(transactions,balances,summary,accountFilter),
  unpaidRevenueInvoices:records.filter(r=>r.kind==='revenue'&&r.status==='unpaid').map(r=>({number:r.number,name:r.name,date:r.date,dueDate:r.dueDate,gross:r.gross})),
  recordCounts:{revenue:records.filter(r=>r.kind==='revenue').length,expense:records.filter(r=>r.kind==='expense').length,clearing:records.filter(r=>r.kind==='clearing').length}
 };
}
