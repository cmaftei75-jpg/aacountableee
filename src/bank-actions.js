export const paymentLabels={private:'A personal payment',nonprofessional:'A non-professional income',card:'Credit card reimbursement',other:'Other',vat:'VAT payment / refund',loan:'Loan',capital:'Capital deposit / withdrawal',transfer:'Transfer between own accounts',realestate:'Income from real estate activities',financial:'Financial income',miscellaneous:'Income from miscellaneous activities',revenue:'Professional income',expense:'Professional expense',clearing:'RHD settlement'};
export function paymentName(t){return t.counterparty||t.name||String(t.description||'').split(/\n/)[0]||'Bank transaction';}
export function paymentLabel(t){return t.classificationLabel||paymentLabels[t.classification]||t.classification||'To classify';}
export function matchesPayment(t,r){return t.amount===(r.kind==='expense'?-r.gross:r.gross);}
export function availablePaymentRecords(t,records,transactions){return records.filter(r=>['revenue','expense','clearing'].includes(r.kind)&&matchesPayment(t,r)&&!transactions.some(x=>x.id!==t.id&&x.recordId===r.id));}

export function deleteBankRows(transactions,records,month=null){
 if(month!==null&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new Error('Selectează o lună validă.');
 const ids=new Set(transactions.filter(t=>month===null||String(t.date||'').startsWith(month+'-')).map(t=>t.id));
 return {transactions:transactions.filter(t=>!ids.has(t.id)),records:records.map(r=>{if(!ids.has(r.sourceBankId))return r;const {sourceBankId,...rest}=r;return rest;}),count:ids.size};
}
