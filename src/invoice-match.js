const compact=value=>String(value||'').toUpperCase().replace(/\(D\)/g,'').replace(/[^A-Z0-9]/g,'');
function keysFor(record){
 const plates=new Set(),jobs=new Set(),units=new Set();
 const addPlate=value=>{const k=compact(value);if(k.length>=5)plates.add(k);};
 const addJob=value=>{const k=compact(value);if(k.length>=5)jobs.add(k);};
 const addUnit=value=>{const k=compact(value);if(/^[A-Z]\d[A-Z0-9]{2,5}$/.test(k))units.add(k);};
 addPlate(record.plate);addUnit(record.unitId);
 const trip=compact(record.tripId);if(/^\d{5,}$/.test(trip))jobs.add(trip);else addUnit(trip);
 const text=[record.description,record.notes,record.route,...(record.items||[]).map(i=>i.description)].filter(Boolean).join(' ');
 const labeledPlate=/\b(?:Fahrzeug[- ]?Kennzeichen|Kennzeichen|license\s*plate|plate)\s*[:#]?\s*([A-ZÄÖÜ]{1,3}[-\s]*[A-Z]{1,2}[-\s]*\d{1,4})/gi;
 for(const m of text.matchAll(labeledPlate))addPlate(m[1]);
 const platePattern=/\b([A-ZÄÖÜ]{1,3})[-\s]*([A-Z]{1,2})[-\s]*(\d{1,4})\b/g;
 for(const m of text.matchAll(platePattern))addPlate(m[1]+m[2]+m[3]);
 const orderPattern=/\b(?:Auftrags(?:nr\.?|nummer)|Order\s*(?:no\.?|number|id|#)|Trip\s*(?:no\.?|number|id|#)|Fahrt\s*(?:nr\.?|nummer|id|#))\s*[:#]?\s*([A-Z0-9-]{4,})/gi;
 for(const m of text.matchAll(orderPattern)){const k=compact(m[1]);if(/^\d{5,}$/.test(k))jobs.add(k);else addUnit(k);}
 const unitPattern=/\b[A-Z]\d[A-Z0-9]{2,5}\b/g;
 for(const m of text.matchAll(unitPattern))addUnit(m[0]);
 return {plates,jobs,units};
}
const overlap=(a,b)=>[...a].filter(x=>b.has(x));
export function autoMatchInsurancePayment(expense,records){
 if(expense.paymentMatchSource==='manual'||expense.paymentMatchDisabled||(expense.paymentRevenueId&&expense.paymentMatchSource!=='auto'))return expense;
 const expenseKeys=keysFor(expense);const revenues=records.filter(r=>r.kind==='revenue');
 const candidates=revenues.map(record=>{const keys=keysFor(record);return {record,job:overlap(expenseKeys.jobs,keys.jobs),unit:overlap(expenseKeys.units,keys.units),plate:overlap(expenseKeys.plates,keys.plates)}});
 const priority=candidates.some(x=>x.job.length)?'job':candidates.some(x=>x.unit.length)?'unit':'plate';
 const matches=candidates.filter(x=>x[priority].length).map(x=>x.record);
 if(!matches.length)return {...expense,paymentMatchSource:'auto',paymentMatchStatus:'unmatched',paymentRevenueIds:[],paymentRevenueId:'',paymentMatchKeys:[]};
 const dates=[...new Set(matches.filter(r=>r.status==='paid'&&/^\d{4}-\d{2}-\d{2}$/.test(r.paymentDate||'')).map(r=>r.paymentDate))];
 const allPaid=matches.every(r=>r.status==='paid'&&/^\d{4}-\d{2}-\d{2}$/.test(r.paymentDate||''));
 const keys=[...new Set(candidates.filter(x=>matches.includes(x.record)).flatMap(x=>x[priority]))];
 const hasOneDate=allPaid&&dates.length===1;
 return {...expense,...(hasOneDate?{paymentDate:dates[0]}:{}),paymentMatchSource:'auto',paymentMatchStatus:hasOneDate?'matched':dates.length>1?'date-ambiguous':'matched-unpaid',paymentRevenueIds:matches.map(r=>r.id),paymentRevenueId:matches.length===1?matches[0].id:'',paymentMatchKeys:keys};
}
