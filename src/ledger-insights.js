import {amounts,totals,taxReserve,isoDate} from './engine.js';
import {getLang,localeTag} from './i18n.js';
function euro(n){return new Intl.NumberFormat(localeTag(),{style:'currency',currency:'EUR'}).format(n/100);}
const T={
ro:{
 draft:()=>['Ciornă salvată','Factura nu intră încă în veniturile și profitul înregistrat.','Când factura este emisă, schimbă starea ei. Plata se confirmă doar la încasarea efectivă.'],
 revenue:p=>[p.profitable?'Ai trecut pe profit!':'Venit nou înregistrat','Din această factură ar rămâne aproximativ '+p.remaining+' după o rezervă orientativă pentru impozit.','Venit fără TVA: '+p.net+'. Rezervă de bugetare: '+p.reserve+' (21,07%). Rămâne orientativ: '+p.remaining+'. Aceasta este o rată fixă de bugetare, nu impozitul tău personal calculat. TVA-ul nu este venit și nu intră în această estimare. Profitul înregistrat în '+p.year+' este '+p.profit+', după cheltuielile înregistrate, fără TVA deductibil. '+(p.paid?'Factura este marcată ca încasată.':'Factura este încă neîncasată: suma nu reprezintă bani primiți în cont.')+' Impozitul real depinde de veniturile anuale totale, deduceri și situația personală; nu sunt incluse toate taxele și contribuțiile. Profitul fiscal EÜR se bazează pe încasări și plăți, nu doar pe facturi.'],
 expense:p=>['Bine făcut, ai înregistrat cheltuiala!','Ai adăugat '+p.deductible+' la costurile profesionale deductibile.'+(p.credit?' TVA potențial deductibil: '+p.credit+'.':''),'Costul ține cont de procentul de utilizare profesională și de tratamentul fiscal ales. Nu este o rambursare garantată și nici o economie egală de impozit. Deducerea TVA necesită documente și condiții fiscale îndeplinite. Profitul înregistrat în '+p.year+' este '+p.profit+'. EÜR folosește plata efectivă.'],
 corrective:p=>['Document corectiv înregistrat','Totalurile au fost actualizate. Profit înregistrat în '+p.year+': '+p.profit+'.','O factură storno sau o corecție poate reduce veniturile ori cheltuielile. Verifică documentul original și starea plății.']
},
de:{
 draft:()=>['Entwurf gespeichert','Die Rechnung fließt noch nicht in den erfassten Umsatz und Gewinn ein.','Ändere den Status, sobald die Rechnung ausgestellt ist. Eine Zahlung gilt erst mit tatsächlichem Zahlungseingang.'],
 revenue:p=>[p.profitable?'Du bist in die Gewinnzone gekommen!':'Neuer Umsatz erfasst','Von dieser Rechnung bleiben etwa '+p.remaining+' nach einer groben Steuerrücklage.','Umsatz ohne USt: '+p.net+'. Budget-Rücklage: '+p.reserve+' (21,07 %). Verbleiben ca.: '+p.remaining+'. Das ist ein fester Planungssatz, keine persönliche Steuerberechnung. Die USt ist kein Umsatz und fließt nicht in diese Schätzung ein. Erfasster Gewinn '+p.year+': '+p.profit+', nach erfassten Kosten ohne abziehbare Vorsteuer. '+(p.paid?'Die Rechnung ist als bezahlt markiert.':'Die Rechnung ist noch offen: Der Betrag ist noch kein Geldeingang.')+' Die echte Steuer hängt von den Jahreseinkünften, Abzügen und deiner persönlichen Situation ab; nicht alle Steuern und Beiträge sind enthalten. Der EÜR-Gewinn beruht auf Zahlungseingängen und -ausgängen, nicht nur auf Rechnungen.'],
 expense:p=>['Gut gemacht, Ausgabe erfasst!','Du hast '+p.deductible+' zu den abziehbaren Betriebsausgaben hinzugefügt.'+(p.credit?' Potenziell abziehbare Vorsteuer: '+p.credit+'.':''),'Die Kosten berücksichtigen den betrieblichen Nutzungsanteil und die gewählte steuerliche Behandlung. Das ist keine garantierte Erstattung und keine gleich hohe Steuerersparnis. Der Vorsteuerabzug setzt gültige Belege und erfüllte Voraussetzungen voraus. Erfasster Gewinn '+p.year+': '+p.profit+'. Die EÜR nutzt tatsächliche Zahlungen.'],
 corrective:p=>['Korrekturbeleg erfasst','Die Summen wurden aktualisiert. Erfasster Gewinn '+p.year+': '+p.profit+'.','Eine Stornorechnung oder Korrektur kann Umsatz oder Kosten verringern. Prüfe das Originaldokument und den Zahlungsstatus.']
},
en:{
 draft:()=>['Draft saved','This invoice isn’t counted in recorded revenue and profit yet.','Update its status once it’s issued. Payment counts only when the money is actually received.'],
 revenue:p=>[p.profitable?'You’re in profit!':'New revenue recorded','About '+p.remaining+' would remain from this invoice after a rough tax reserve.','Revenue excl. VAT: '+p.net+'. Budget reserve: '+p.reserve+' (21.07%). Roughly remaining: '+p.remaining+'. This is a fixed budgeting rate, not your personal tax calculation. VAT isn’t income and isn’t part of this estimate. Recorded profit for '+p.year+' is '+p.profit+', after recorded costs, excluding deductible input VAT. '+(p.paid?'The invoice is marked as paid.':'The invoice is still unpaid: the amount is not money received yet.')+' Actual tax depends on total annual income, deductions and your situation; not all taxes and contributions are included. EÜR profit is based on payments received and made, not just invoices.'],
 expense:p=>['Well done, expense recorded!','You added '+p.deductible+' to deductible business costs.'+(p.credit?' Potentially deductible input VAT: '+p.credit+'.':''),'The cost reflects the business-use share and the chosen tax treatment. It is not a guaranteed refund nor an equal tax saving. Input VAT deduction requires valid documents and met conditions. Recorded profit for '+p.year+' is '+p.profit+'. EÜR uses actual payments.'],
 corrective:p=>['Correction recorded','Totals have been updated. Recorded profit for '+p.year+': '+p.profit+'.','A credit note or correction can reduce revenue or costs. Check the original document and payment status.']
}
};
export function recordInsight(record,records){
 if(!['expense','revenue'].includes(record.kind))return null;
 const prior=records.find(r=>r.id===record.id);
 if(prior&&['gross','status','paymentDate','date','professionalUse','vatRate','taxTreatment','kind'].every(k=>prior[k]===record[k])&&JSON.stringify(prior.items||[])===JSON.stringify(record.items||[]))return null;
 const year=Number(isoDate(record.date).slice(0,4));if(!Number.isInteger(year)||year<2000||year>2099)return null;
 const next=[...records.filter(r=>r.id!==record.id),record],before=totals(records,year),after=totals(next,year),a=amounts(record);
 const profitable=before.profit<=0&&after.profit>0;
 const L=T[getLang()]||T.ro;
 const context={year,profit:after.profit,cashProfit:after.cashProfit,net:a.net,vat:a.vat,status:record.status,kind:record.kind};
 const out=(arr,sound,extra)=>({title:arr[0],body:arr[1],details:arr[2],context:extra||context,sound});
 if(record.status==='draft')return out(L.draft(),'pop');
 if(record.kind==='revenue'&&a.net>0){
  const reserve=taxReserve(a.net),remaining=a.net-reserve;
  const arr=L.revenue({profitable,remaining:euro(remaining),net:euro(a.net),reserve:euro(reserve),year,profit:euro(after.profit),paid:record.status==='paid'});
  return out(arr,profitable?'coin':'pop',{...context,reserve,remaining});
 }
 if(record.kind==='expense'&&a.gross>0)return out(L.expense({deductible:euro(a.deductible),credit:a.credit>0?euro(a.credit):'',year,profit:euro(after.profit)}),'pop');
 return out(L.corrective({year,profit:euro(after.profit)}),'pop');
}
