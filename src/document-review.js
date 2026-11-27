// Keep AI discrepancies for reference; invoice totals take precedence when saving.
import {isoDate} from './engine.js';
const kinds=['revenue','expense','clearing'];
const types={serviceProviderInvoice:'revenue',backendInvoice:'expense',insuranceInvoice:'expense',factoringInvoice:'expense'};
function fileType(name){const stem=String(name).split('/').pop().replace(/\.pdf$/i,'');return Object.keys(types).find(type=>new RegExp('^'+type+'(?:[ _().-]|$)','i').test(stem))||'';}
function integer(value){const n=Number(value);return Number.isFinite(n)?Math.round(n):0;}
export function normalizeDocuments(data,fileName=''){
 const candidates=Array.isArray(data)?data:Array.isArray(data?.records)?data.records:Array.isArray(data?.documents)?data.documents:Array.isArray(data?.invoices)?data.invoices:data?.record?[data.record]:data&&typeof data==='object'&&('gross' in data||'number' in data||'name' in data)?[data]:[];
 const rows=candidates.filter(r=>r&&typeof r==='object'&&!Array.isArray(r));
 if(!rows.length)return [];
 return rows.map(raw=>{
  const r=raw&&typeof raw==='object'?raw:{};
  const clean={};
  for(const key of ['number','name','date','dueDate','deliveryDate','paymentDate','category','description','tripId','unitId','plate','route','km','notes','invoiceReference','clientAddress','clientVatId'])clean[key]=typeof r[key]==='string'?r[key]:typeof r[key]==='number'?String(r[key]):'';
  for(const key of ['date','dueDate','deliveryDate','paymentDate'])clean[key]=isoDate(clean[key]);
  const hint=rows.length===1?fileType(fileName):'';
  const documentType=hint||(Object.hasOwn(types,r.documentType)?r.documentType:'');
  const kind=documentType==='insuranceInvoice'||r.taxTreatment==='insurance'?'expense':types[documentType]||(kinds.includes(r.kind)?r.kind:'expense');
  const routingNotice=kinds.includes(r.kind)&&kind!==r.kind&&r.taxTreatment!=='insurance'?'Document type '+documentType+' routes to '+kind+'. Please verify the counterparty and totals against the original.':'';
  const taxTreatment=documentType==='insuranceInvoice'?'insurance':['insurance','standard','exempt','small-business','foreign'].includes(r.taxTreatment)?r.taxTreatment:'standard';
  const printedNet=Number.isSafeInteger(r.netTotal)?r.netTotal:null,printedVat=Number.isSafeInteger(r.vatAmount)?r.vatAmount:null;const printable=kind==='expense'&&taxTreatment!=='insurance'&&printedNet>0&&printedVat>=0;const printedRate=printable?Math.round(printedVat/printedNet*100):null;const gross=printable?printedNet+printedVat:integer(r.gross);const isRhd=documentType==='factoringInvoice'||/rhd|rechnungsstelle/i.test(String(clean.name||''));const vatRateFinal=isRhd?19:taxTreatment==='insurance'?0:(printable&&[7,19].includes(printedRate))?printedRate:([0,7,19].includes(Number(r.vatRate))?Number(r.vatRate):0);
  const extractedItems=Array.isArray(r.items)?r.items.filter(i=>i&&typeof i==='object').map(i=>{const vr=[0,7,19].includes(Number(i.vatRate))?Number(i.vatRate):0;const net=Number.isSafeInteger(i.net)?i.net:null;return {description:typeof i.description==='string'?i.description:'',gross:net!==null?net+Math.round(net*vr/100):integer(i.gross),vatRate:vr};}):[];
  const items=kind==='revenue'?extractedItems:[];
  const lineGross=items.reduce((sum,i)=>sum+i.gross,0);
  const mismatch=items.length>0&&lineGross!==gross;
  const fileBase=String(fileName).split('/').pop();const ergoInsurance=(documentType==='insuranceInvoice'||taxTreatment==='insurance')&&(/^VS-\d{2}-/i.test(fileBase)||/ERGO/i.test([r.name,r.description,r.notes].filter(Boolean).join(' ')));const supplierName=ergoInsurance?'ERGO Versicherung AG':clean.name;
  return {...clean,name:supplierName,documentType,kind,gross,items,isCreditNote:r.isCreditNote===true||r.creditNote===true||['credit-note','cancellationInvoice','creditNote','supplierCredit'].includes(r.documentType),vatRate:vatRateFinal,professionalUse:100,status:r.status==='paid'&&clean.paymentDate?'paid':'unpaid',taxTreatment,category:taxTreatment==='insurance'?'Business Insurances':['backendInvoice','factoringInvoice'].includes(documentType)?'Commissions':clean.category,confidence:Math.max(1,Math.min(100,Number(r.confidence)||60)),routingNotice,extractionReview:mismatch?{code:'line-total-mismatch',documentGross:gross,extractedLineGross:lineGross,originalItems:extractedItems,resolution:null}:null};
 });
}
export function unresolvedExtraction(record){const review=record.extractionReview;if(!review||['confirmed-invoice-summary','invoice-summary'].includes(review.resolution))return false;if(!record.items?.length)return true;return record.items.reduce((sum,item)=>sum+integer(item.gross),0)!==review.documentGross;}

export function invoiceForSave(record){
 if(record.kind!=='revenue'||!unresolvedExtraction(record))return record;
 const review=record.extractionReview;
 return {...record,gross:review.documentGross,items:[],extractionReview:{...review,originalItems:review.originalItems||record.items||[],resolution:'invoice-summary'}};
}
