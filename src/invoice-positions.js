// Read printed positions, including PDFs whose font omits "s" in text extraction.
const price=/^(.*?)\s+(0|7|19)\s*%\s*([\d.]+,\d{2})\s*€?\s*$/;
const toCents=value=>Math.round(Number(value.replace(/\./g,'').replace(',','.'))*100);
const compact=line=>line.replace(/\s+/g,'');
const cleanText=text=>text.replace(/\bDie el\b/g,'Diesel').replace(/\bDeut che Po t\b/g,'Deutsche Post').replace(/Unit-ID OH\s+-/g,'Unit-ID OH-');
export function parsePrintedPositions(lines){
 const start=lines.findIndex(l=>/^#Be(?:s)?chreibung/i.test(compact(l)));
 if(start<0)return null;
 const end=lines.findIndex((l,i)=>i>start&&/^(Zwi(?:s)?chen(?:s)?umme|Ge(?:s)?amt\(Netto\))/i.test(compact(l)));
 if(end<0)return null;
 const groups=[];
 for(const l of lines.slice(start+1,end)){
  if(/^Ko(?:s)?ten(?:s)?telle:/i.test(compact(l)))continue;
  const match=l.match(price);
  if(match){groups.push({description:cleanText(match[1].replace(/^\d+\s+(?=\d{2}\.)/,'').trim()),net:toCents(match[3]),vatRate:Number(match[2])});}
  else if(groups.length&&l.trim())groups[groups.length-1].description+=' '+cleanText(l.trim());
 }
 const readTotal=pattern=>{const row=lines.find(l=>pattern.test(compact(l)));const match=row?.match(/([\d.]+,\d{2})\s*€?\s*$/);return match?toCents(match[1]):null;};
 const netTotal=readTotal(/^Ge(?:s)?amt\(Netto\)/i);
 const gross=readTotal(/^Ge(?:s)?amtinkl\.USt/i);
 const items=groups.map(i=>({...i,gross:i.net+Math.round(i.net*i.vatRate/100)}));
 if(!items.length||netTotal===null||gross===null||items.reduce((s,i)=>s+i.net,0)!==netTotal||items.reduce((s,i)=>s+i.gross,0)!==gross)return null;
 return {items,netTotal,gross,vat:gross-netTotal};
}
