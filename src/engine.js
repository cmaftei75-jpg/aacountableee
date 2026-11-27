export const YEAR=2026;
// Accepts 2026-11-23 or German 23.11.2026 / 23/11/2026 and returns ISO YYYY-MM-DD.
export function isoDate(d){const s=String(d||'').trim();const m=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):s;}
export const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format((n||0)/100);
export const cents=n=>Math.round(Number(String(n).replace(',','.'))*100)||0;
export const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
export const quarter=d=>Math.floor((Number(isoDate(d).slice(5,7))-1)/3)+1;
export const inYear=(d,y=YEAR)=>isoDate(d).startsWith(String(y));
export function amounts(r){r=normalizeExpenseSign(r);if(Array.isArray(r.items)&&r.items.length&&r.taxTreatment!=='insurance'){const use=r.kind==='expense'?Math.min(100,Math.max(0,Number(r.professionalUse??100)))/100:1;const base=r.items.reduce((s,item)=>{const a=amounts({...item,items:null,professionalUse:100});return {gross:s.gross+a.gross,net:s.net+a.net,vat:s.vat+a.vat};},{gross:0,net:0,vat:0});return {...base,credit:Math.round(base.vat*use),deductible:Math.round(base.net*use)};}const gross=Math.round(Number(r.gross)||0);const rate=r.taxTreatment==='insurance'?0:Number(r.vatRate)||0;const net=Math.round(gross/(1+rate/100));const vat=gross-net;const use=r.kind==='expense'?Math.min(100,Math.max(0,Number(r.professionalUse??100)))/100:1;return {gross,net,vat,credit:Math.round(vat*use),deductible:Math.round(net*use)};}
export function totals(records,year=YEAR,q=null){const rev=records.filter(r=>r.kind==='revenue'&&r.status!=='draft'&&inYear(r.date,year));const exp=records.filter(r=>r.kind==='expense'&&inYear(r.date,year));const paid=records.filter(r=>r.kind==='revenue'&&r.status==='paid'&&inYear(r.paymentDate,year)&&(!q||quarter(r.paymentDate)===q));const inputs=records.filter(r=>r.kind==='expense'&&inYear(r.vatDate||r.date,year)&&(!q||quarter(r.vatDate||r.date)===q));const sum=(a,key)=>a.reduce((s,r)=>s+amounts(r)[key],0);const revenue=sum(rev,'net'),costs=sum(exp,'deductible'),output=sum(paid,'vat'),input=sum(inputs,'credit');const paidExp=records.filter(r=>r.kind==='expense'&&r.status==='paid'&&inYear(r.paymentDate,year)&&(!q||quarter(r.paymentDate)===q));const cashProfit=sum(paid,'net')-sum(paidExp,'deductible');const byRate=rate=>paid.reduce((s,r)=>s+(Array.isArray(r.items)&&r.items.length?r.items.filter(i=>Number(i.vatRate)===rate).reduce((v,i)=>v+amounts(i).net,0):Number(r.vatRate)===rate?amounts(r).net:0),0);const paidNet19=byRate(19);const paidNet7=byRate(7);return {revenue,costs,profit:revenue-costs,output,input,vat:output-input,cashProfit,paidNet19,paidNet7,cash:sum(paid,'gross')-sum(paidExp,'gross'),paidRevenue:sum(paid,'net'),paidCosts:sum(paidExp,'deductible')};}
// Optional budgeting reserve matching the supplied reference, not a tax assessment.
export function taxReserve(cashCents){return Math.round(Math.max(0,Math.round(Number(cashCents)||0))*2107/10000);}
export function incomeTax(profit){const x=Math.max(0,Math.floor(profit/100));let t=0;if(x>277825)t=.45*x-19470.38;else if(x>69878)t=.42*x-11135.63;else if(x>17799){const z=(x-17799)/10000;t=(173.10*z+2397)*z+1034.87;}else if(x>12348){const y=(x-12348)/10000;t=(914.51*y+1400)*y;}return Math.max(0,Math.floor(t)*100);}
export const categories=['Commissions','Subcontracting','Business Insurances','Fuel & EV Charging','Train & Public Transport','Vehicle Equipment & Accessories','Telecom & Software','Bank & Factoring Fees','Other business costs'];
export function blank(kind='expense'){return {id:crypto.randomUUID(),kind,number:'',name:'',date:today(),dueDate:'',paymentDate:'',deliveryDate:'',vatDate:'',gross:0,vatRate:19,professionalUse:100,status:kind==='expense'?'paid':'unpaid',category:kind==='expense'?categories[0]:'Sales of services',description:'',notes:'',tripId:'',unitId:'',plate:'',route:'',km:'',taxTreatment:'standard',confidence:null};}
export function csv(rows){return '\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\r\n');}
export function download(name,content,type='text/csv;charset=utf-8'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
export function parseCSV(text){let rows=[],row=[],v='',quoted=false;const delim=text.split('\n')[0].split(';').length>text.split('\n')[0].split(',').length?';':',';for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){v+='"';i++;}else quoted=!quoted;}else if(c===delim&&!quoted){row.push(v);v='';}else if(c==='\n'&&!quoted){row.push(v.replace(/\r$/,''));rows.push(row);row=[];v='';}else v+=c;}if(v||row.length){row.push(v.replace(/\r$/,''));rows.push(row);}return rows.filter(r=>r.some(Boolean));}

// Costs are stored as positive magnitudes; their expense kind supplies the direction.
// Explicit supplier credits/cancellations retain their signed accounting amounts.
// Every expense is a paid cost, dated on the detected document date unless a payment date was entered.
export function settleExpense(record){
 if(record.kind!=='expense')return record;
 return {...record,status:'paid',paymentDate:record.paymentDate||record.date};
}
export function normalizeExpenseSign(record){
 if(record.kind!=='expense'||Number(record.gross)>=0)return record;
 const isCredit=record.isCreditNote===true||record.creditNote===true||['credit-note','cancellationInvoice','creditNote','supplierCredit'].includes(record.documentType)||/(?:storno|cancellation|credit[ _-]?note)/i.test((record.fileName||'')+' '+(record.description||''));
 if(isCredit)return record;
 const items=Array.isArray(record.items)&&record.items.reduce((s,i)=>s+(Number(i.gross)||0),0)<0?record.items.map(i=>({...i,gross:-(Number(i.gross)||0)})):record.items;
 return {...record,gross:Math.abs(Number(record.gross)),sourceGross:record.sourceGross??record.gross,items};
}
