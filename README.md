# Medical Learning OS

PWA local-first di formazione continua per MMG. Dettagli tecnici in `PROJECT.md`, regole di sviluppo in `CLAUDE.md`.

## Avvio in locale (Windows)
1. Installa Node.js LTS (≥ 20) da nodejs.org.
2. Nella cartella del progetto: `npm install`, poi `npm run dev` → apri l'indirizzo mostrato.
3. Test: `npm test` · Test end-to-end: `npx playwright install chromium` poi `npm run e2e` · Build: `npm run build` (cartella `dist/`).

## Versione Windows: .exe portatile
- `MedicalLearningOS-<versione>-portatile.exe`: un solo file, nessuna installazione, nessun diritto di amministratore.
- Primo avvio: Windows SmartScreen può avvisare ("Windows ha protetto il PC") perché l'exe non è firmato → «Ulteriori informazioni» → «Esegui comunque».
- Dati: `%APPDATA%\MedicalLearningOS` (restano anche se sposti o sostituisci l'exe). Modalità chiavetta: crea una cartella `MedLearn-dati` accanto all'exe e i dati verranno salvati lì.
- I dati dell'exe e quelli della versione web/iPhone sono separati: per spostarli usa Backup → esporta/importa.
- Ricompilare: `npm run dist:win` (output in `release/`). Test della versione desktop: `npm run e2e:desktop`.

## Installazione come app web (Windows, iPhone, tablet)
Serve un hosting HTTPS statico per la cartella `dist/`:
- Netlify Drop: trascina la cartella `dist/` (o il contenuto dello zip "app-dist") su app.netlify.com/drop.
- GitHub Pages: carica il progetto in un repository, Settings → Pages → Source "GitHub Actions"; il workflow incluso esegue i test e pubblica a ogni push su `main`.
- Windows (Chrome/Edge): icona "Installa" nella barra degli indirizzi.
- iPhone/iPad (Safari): Condividi → "Aggiungi alla schermata Home".

I dati restano nel browser di ciascun dispositivo (IndexedDB): nessun server, nessuna telemetria.
Per spostarli tra dispositivi: Backup → esporta JSON → importa sull'altro dispositivo.
Esporta un backup su file regolarmente: è l'unica copia fuori dal browser.
Su Windows (Chrome/Edge) attiva in Backup il "backup automatico su cartella" scegliendo una cartella OneDrive/Google Drive.
