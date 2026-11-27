# Accountable — cu Claude ca asistent AI

Aplicația ta de contabilitate (Gewerbetreibender, Fahrzeugüberführung, Istversteuerung) mutată de pe Websim, cu **Claude** în locul AI-ului Websim. Logica, formulele, fluxurile și ecranele sunt aceleași.

## Pornire rapidă (2 minute)

Ai nevoie doar de **Node.js 18+**. Nu trebuie `npm install` pentru varianta gata construită din `www/`.

```bash
# varianta A: cheia Claude stă pe server (recomandat)
ANTHROPIC_API_KEY=sk-ant-... node server/server.mjs
# Windows PowerShell:  $env:ANTHROPIC_API_KEY="sk-ant-..."; node server/server.mjs
```

Deschide `http://localhost:8080` → Meniu (☰) → **Claude AI și server** → alege **Serverul meu** → Testează conexiunea → Salvează.

Varianta B (fără cheie pe server): pornește `node server/server.mjs`, apoi în aplicație alege **Cheie API** și lipește cheia ta Anthropic (se păstrează doar pe acel dispozitiv). Cheia o creezi în console.anthropic.com → API Keys.

## Unde lucrează Claude

| Loc în aplicație | Înainte (Websim) | Acum |
|---|---|---|
| Asistentul AI („Ask your Tax Coach”, „Întreabă în…”, notificările de registru) | `websim.chat.completions.create` în `Coach.jsx` | `complete()` din `src/ai.js` |
| Citirea facturilor/bonurilor (PDF, poze) | `extract()` în `storage.js` | același prompt, trimis la Claude cu imaginile paginilor |
| Citirea extraselor bancare PDF | `extractBankPDF()` în `storage.js` | același prompt și aceeași schemă JSON, trimise la Claude |

`src/ai.js` păstrează exact contractul vechi (`{messages, json, schema} → {content}`), deci tot codul de validare și normalizare (`document-review.js`, `bank-import.js`, `invoice-positions.js`) a rămas neschimbat. JSON-ul e garantat prin „tool use” forțat.

Pentru întrebări (sold, TVA, profit), asistentul primește pe lângă rezumatul de până acum și `facts` (din `src/coach-context.js`), calculate cu aceleași funcții ca ecranele: soldul din ultimul extras importat, „disponibil după taxe estimate”, TVA pe trimestre cu Kz 81/86/66/83, rezerva 21,07 %, facturile neîncasate.

## Backup & Sync

- **ZIP offline**: funcționează oriunde, ca înainte.
- **Sync în cloud** (cod ACCT-…): rula pe serverul Websim. Acum rulează pe serverul tău (`server/server.mjs`, aceeași API `/api/backup/*`, date criptate pe dispozitiv, stocate în `data/`). Contul Websim a fost înlocuit cu un ID generat automat pe dispozitiv. În APK, pune adresa serverului în Meniu → Claude AI și server.
- Opțional: `ACCESS_TOKEN=un-cod-lung` protejează serverul; același cod se pune în aplicație la „Cod de acces server”.

## APK pentru Android

**Opțiunea 1 – GitHub Actions (fără Android Studio):** urcă folderul într-un repo GitHub. Workflow-ul `.github/workflows/android-apk.yml` construiește automat `app-debug.apk` (Actions → ultima rulare → Artifacts → `accountable-apk`). Aplicația are tot codul inclus (funcționează și fără internet, cu excepția lui Claude și a sync-ului).

**Opțiunea 2 – local:** instalează Android Studio, apoi:
```bash
npm install
npm run android:init     # build offline + proiect Android
npm run android:open     # Build → Build APK(s)
```

**Opțiunea 3 – PWA:** găzduiește serverul pe HTTPS și instalează din Chrome (⋮ → Instalează aplicația), sau generează APK cu pwabuilder.com din adresa ta.

În APK-ul Capacitor (opțiunile 1–2): exportul CSV/ZIP și „Print / save PDF” nu pot descărca sau tipări încă, fiindcă WebView-ul Android nu suportă descărcări sau `window.print`. În PWA (opțiunea 3) acestea funcționează. Le pot rezolva într-o rundă viitoare, cu plugin-uri native.

## Structura codului

```
src/            sursele (editezi aici)
  app.jsx         ecranele principale, stări, salvare, import, bancă, taxe, backup
  engine.js       formulele: net/TVA, totaluri, Kz, rezervă 21,07 %, impozit
  ai.js           conexiunea cu Claude  ← nou
  coach-context.js cifrele trimise asistentului ← nou
  AISettings.jsx  ecranul „Claude AI și server” ← nou
  Coach.jsx, Review.jsx, RevenueDetails.jsx, BankView.jsx, BankReview.jsx, BankDelete.jsx, LedgerNotice.jsx, ui.jsx, count.jsx
  storage.js, document-review.js, invoice-*.js, bank-*.js, ledger-insights.js, reports.js, i18n.js, backup-sync.js, sfx.js, sw.js
  *.css, assets/, vendor/ (pdf.js, JSZip)
www/            versiunea construită, servită de server și împachetată în APK
server/server.mjs  server Node fără dependențe: aplicație + proxy Claude + backup
docs/           captura de referință a designului și serverul Websim original
```

După orice modificare în `src/`: `npm install` (o dată), apoi `npm run build`, sau `npm run build:offline` pentru varianta fără CDN.

Fișierele `.jsx` de pe Websim erau compilate (`jsxDEV(...)`). Le-am readus la JSX curat și am verificat automat că, recompilate, sunt identice cu originalul.
