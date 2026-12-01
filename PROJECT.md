# Medical Learning OS — PROJECT.md

PWA personale di formazione continua per MMG: skill tree RPG, active recall (FSRS), diario clinico.
Stack: React 19 · TypeScript · Vite 8 · Dexie 4 (IndexedDB) · Zod · vite-plugin-pwa · React Flow (M2) · ts-fsrs (M3) · Vitest.

## Architettura
```
src/
  app/            Shell, routing hash, provider UI
  core/           logica pura, nessuna dipendenza da React
    db/           types.ts (modello), schema.ts (Dexie+versioni), repo.ts (CRUD+integrità), tree.ts
    seed/         curriculum iniziale (solo struttura, nessun contenuto clinico)
    backup/       export/import JSON (Zod+checksum), Markdown, snapshot interni
    storage/      persistenza storage, stato backup
  modules/<nome>/ un modulo per funzione (curriculum, sources, backup, …)
  ui/             componenti condivisi (Field, Modal/Confirm, Toast)
tests/            Vitest (core)
```

## Versione desktop (Electron, .exe portatile)
- `desktop/main.cjs`: serve `dist-desktop/` da `app://medlearn/` (CSP restrittiva, nessuna rete), istanza singola, link esterni nel browser di sistema, permessi negati, posizione finestra salvata.
- `desktop/preload.cjs` → `window.mlosDesktop` (tipi in `src/core/desktop.ts`): backup automatico su cartella via processo principale (nomi file validati, scrittura atomica), backup finale alla chiusura della finestra.
- Dati in `%APPDATA%\MedicalLearningOS` o in `MedLearn-dati` accanto all'exe (modalità chiavetta). `MLOS_DATA_DIR` solo per i test.
- Build: `npm run build:desktop` (Vite con `MLOS_DESKTOP=1`: niente service worker) · `npm run dist:win` (electron-builder, target portable x64, nessuna dipendenza runtime nell'asar).

## Privacy e distribuzione (dic 2026)
- Repository privato, GitHub Pages disattivato: l'app non è pubblicata su internet. `.github/workflows/test.yml` esegue solo typecheck e test.
- PC: exe portatile. iPhone: solo hosting HTTPS privato della cartella `dist/` (es. Tailscale Serve dal PC), da configurare.
- Materiali del master e dati di studio restano nel dispositivo (IndexedDB) e nei backup dell'utente, mai nel repository.
- Il seed contiene il piano formativo personale (master, corso): il repository deve restare privato.

## Percorso 2031 (v0.3)
- Home **Percorso**: 5 aree con peso (A dolore e cure palliative 30%, B POCUS 25%, C mesoterapia 15%, D IA 10%, E medicina generale 20%), barra = obiettivi segnati come raggiunti (autovalutazione), prossimo obiettivo, competenze in focus, attività formative.
- Pagina **area** (`#/area/<id>`): competenze con obiettivi da spuntare, focus ☆, peso modificabile, catalogo per espandere l'area.
- Seed v2 = `src/core/seed/curriculum.ts`: area A sulle 5 aree del Master eCampus, area C sul programma del corso EDI Academy, POCUS a 4 livelli (teoria, interpretazione, acquisizione, esecuzione). Obiettivi = bozze formative, nessun contenuto clinico.
- Vecchio curriculum = `legacy-v1.ts`: serve alla migrazione (nodi v1 non modificati sostituiti, quelli toccati conservati) e come **catalogo** innestabile sotto B ed E.

## Modello dati (schema Dexie v3)
- `nodes` — albero competenze (`parentId`); livello derivato dalla profondità: 0 disciplina, 1 competenza, ≥2 sottocompetenza. Flag `timeCritical`, `status` (draft/reviewed/outdated), `tags`, `sourceIds`.
- `edges` — `prerequisite` (source prerequisito di target, aciclico) e `crosslink`.
- v3: `nodes.weight` (solo aree), `nodes.focus`, `objectives.achievedAt` (autovalutazione), tabella `activities` (master, corsi, congressi…).
- `objectives`, `assessments` (verifiche: free_recall, flashcard, visual_quiz, procedure, case, ddx, transfer), `attachments` (Blob; `assessmentId` ⇒ immagine/materiale di una verifica).
- `tombstones` — registro eliminazioni (`table:id`, `deletedAt`): il merge non resuscita dati cancellati e propaga le eliminazioni tra dispositivi.
- `sources` — fonti con ente, anno, URL, pagina, versione, data verifica, stato epistemico.
- `snapshots` — dump completi con Blob, conservazione per categoria: 7 giornalieri (solo se i dati cambiano), 10 automatici, 5 manuali.
- `meta` (dati esportati) · `local` (solo dispositivo: ultimo export, cartella backup automatico).
- Migrazione v1→v2 testata (`tests/v2.test.ts`). Ogni eliminazione restituisce un `DeletedBundle` per l'Annulla.
- Previsti: `cards`/`reviews` (FSRS, M3), `diary`, `errors` (M4).

## Backup
- Formato `medical-learning-os` schema 2 (legge anche lo schema 1): JSON con checksum SHA-256, allegati base64, tombstone.
- Import validato (Zod + integrità referenziale): `replace` o `merge` (last-write-wins + tombstone). Snapshot prima di scrivere; scrittura atomica.
- Backup automatico su cartella (File System Access, Chrome/Edge desktop): 1 file/giorno se ci sono modifiche, ultimi 14, ogni 10 min e alla chiusura.
- Verifica/riparazione integrità dell'archivio dalla pagina Backup. Export Markdown del curriculum.

## Test
- `npm test` — 42 test Vitest (inclusi curriculum 2031, catalogo, migrazione del seed v1) (repo, seed, backup, merge/tombstone, migrazione, auto-backup con cartella finta, UI, sanificazione Markdown).
- `npm run e2e` — 8 scenari Playwright (incluso percorso: focus e obiettivi) × desktop/mobile sulla build di produzione (persistenza, annulla, immagini, export→import, offline, Markdown).
- `npm run e2e:desktop` — 3 scenari Electron (avvio/CSP/persistenza tra riavvii, link esterni, backup su cartella anche alla chiusura); `MLOS_EXE=<binario>` per testare l'app impacchettata.
- `npm run e2e:webkit` — stessi scenari col motore di Safari (richiede `npx playwright install webkit`; non eseguito nell'ambiente di sviluppo).

## Milestone
1. ✅ Database, curriculum, editor, backup (v0.2: tombstone, annulla, immagini nelle verifiche, Markdown, backup automatico)
2. ⏳ Skill Tree interattivo (React Flow)
3. ⏳ Memory Recall (FSRS) e Daily Quest
4. ⏳ Clinical Diary ed Error Memory
5. ⏳ Import/export contenuti (prompt LLM) e Evidence Library completa
6. ⏳ Clinical Arena e Analytics

## Sync futura
UUID + `updatedAt` + tombstone su ogni record ⇒ il merge dell'import è già un protocollo di sincronizzazione offline (cartella condivisa o backend opzionale).

## Limiti noti
- Nessun test su Safari/iPhone reale; WebKit E2E da eseguire in locale.
- L'exe Windows è compilato e verificato nel contenuto, ma i test desktop girano sulla build Linux equivalente: primo avvio reale su Windows da confermare. Exe non firmato (avviso SmartScreen).
- Allegati grandi aumentano molto i backup (base64) e gli snapshot interni.
- Gli snapshot vivono nello stesso IndexedDB: se il browser cancella i dati, spariscono anche loro.
