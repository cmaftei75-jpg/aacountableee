export const LANGS=[['ro','RO'],['de','DE'],['en','EN']];
export const LANG_NAMES={ro:'Română',de:'Deutsch',en:'English'};
const TAGS={ro:'ro-RO',de:'de-DE',en:'en-GB'};
let lang='ro';
try{const saved=localStorage.getItem('ledger-lang');if(TAGS[saved])lang=saved;}catch(e){}
try{document.documentElement.lang=lang;}catch(e){}
export const getLang=()=>lang;
export function setLang(l){
 if(!TAGS[l])return;
 lang=l;
 try{localStorage.setItem('ledger-lang',l);}catch(e){}
 try{document.documentElement.lang=l;}catch(e){}
}
export const localeTag=()=>TAGS[lang];
// English keys are the fallback; only non-English strings need entries.
const DICT={
ro:{'Claude AI & server':'Claude AI și server','Your business, at a glance':'Afacerea ta, dintr-o privire','Profit':'Profit','Cash change':'Variație cash','Tax reserve':'Rezervă impozit','This Month':'Luna aceasta','Revenues':'Venituri','Expenses':'Cheltuieli','Taxes':'Taxe','Total':'Total','Deductible costs':'Costuri deductibile','All quarters':'Toate trimestrele','Company profile':'Profil firmă','Tax settings':'Setări fiscale','ELSTER export':'Export ELSTER','Vehicle / trip log':'Vehicul / jurnal curse','Categories':'Categorii','Workspace & plan':'Spațiu de lucru și plan','Your data & backups':'Datele tale și backup-uri','Ask in':'Întreabă în','ledger':'registru','View explanation':'Vezi explicația','Close notification':'Închide notificarea','Your assistant':'Asistentul tău','Ask the AI assistant':'Întreabă asistentul AI','Home':'Acasă','Bank':'Bancă','Choose from paid invoices':'Alege din facturile încasate','Hide invoice list':'Ascunde lista de facturi','Selected invoice:':'Factură selectată:','Invoice':'Factură','No paid revenue invoices with a payment date yet.':'Nu există încă facturi de venit încasate cu data plății completată.','Auto-matched to revenue:':'Potrivire automată cu venitul:','Payment date copied automatically.':'Data plății a fost preluată automat.','Matches found, but payment dates differ. Please verify.':'Potrivire găsită, dar datele plăților diferă. Verifică data.','Matched revenue is not marked paid yet.':'Venitul potrivit nu este marcat încă drept încasat.','No matching revenue invoice found. Please check the trip or plate details.':'Nu am găsit factura de venit potrivită. Verifică numărul cursei sau numărul de înmatriculare.'},
de:{'Claude AI & server':'Claude-KI & Server','Your business, at a glance':'Dein Geschäft auf einen Blick','Profit':'Gewinn','Cash change':'Cash-Veränderung','Tax reserve':'Steuerrücklage','This Month':'Dieser Monat','Revenues':'Einnahmen','Expenses':'Ausgaben','Taxes':'Steuern','Total':'Gesamt','Deductible costs':'Abziehbare Kosten','All quarters':'Alle Quartale','Company profile':'Firmenprofil','Tax settings':'Steuereinstellungen','ELSTER export':'ELSTER-Export','Vehicle / trip log':'Fahrzeug / Fahrtenbuch','Categories':'Kategorien','Workspace & plan':'Arbeitsbereich & Tarif','Your data & backups':'Deine Daten & Backups','Ask in':'Frage auf','ledger':'Journal','View explanation':'Details ansehen','Close notification':'Hinweis schließen','Your assistant':'Dein Assistent','Ask the AI assistant':'KI-Assistent fragen','Home':'Start','Bank':'Bank','Choose from paid invoices':'Aus bezahlten Rechnungen wählen','Hide invoice list':'Rechnungsliste ausblenden','Selected invoice:':'Ausgewählte Rechnung:','Invoice':'Rechnung','No paid revenue invoices with a payment date yet.':'Noch keine bezahlte Einnahmenrechnung mit Zahlungsdatum vorhanden.','Auto-matched to revenue:':'Automatisch zugeordnet zu Einnahme:','Payment date copied automatically.':'Zahlungsdatum automatisch übernommen.','Matches found, but payment dates differ. Please verify.':'Zuordnungen gefunden, aber die Zahlungsdaten unterscheiden sich. Bitte prüfen.','Matched revenue is not marked paid yet.':'Die passende Einnahme ist noch nicht als bezahlt markiert.','No matching revenue invoice found. Please check the trip or plate details.':'Keine passende Einnahmerechnung gefunden. Bitte Fahrt- oder Kennzeichendaten prüfen.'},
en:{}
};
export function t(s){const d=DICT[lang];return (d&&d[s])||s;}
