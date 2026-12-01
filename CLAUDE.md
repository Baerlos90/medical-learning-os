# CLAUDE.md — regole operative

Leggi PROJECT.md per architettura e stato milestone. Non rileggere file non necessari.

## Regole
- Risposte in chat ≤150 parole. Scrivi nei file, non riprodurre codice in chat. Niente agenti multipli.
- Lingua UI e contenuti: italiano. Codice/identificatori: inglese.
- Local-first: nessun backend, nessuna telemetria, nessuna chiamata di rete automatica.
- Mai inventare fonti o contenuti clinici. Contenuti nuovi = `status: 'draft'`.
- Solo casi sintetici/anonimizzati: nessun campo per dati identificativi del paziente.
- Non simulare funzionalità mancanti: niente pulsanti finti o dati fittizi in UI.
- Il core non dipende da LLM (eventuali integrazioni: import/export strutturato, API opzionale).
- Privacy: repository GitHub privato; nessuna pubblicazione pubblica dell'app (niente GitHub Pages, Netlify o simili).
- Materiali del master (domande, risposte, dispense) e dati di studio dell'utente: mai nel codice, nei seed, nei test o nei commit. Entrano solo tramite import locale sul dispositivo.

## Dati
- Tutte le scritture passano da `src/core/db/repo.ts` (transazioni Dexie, validazione, integrità referenziale).
- Cambi di schema: nuova `db.version(n)` in `schema.ts` + migrazione + `BACKUP_SCHEMA_VERSION` + test.
- Ogni eliminazione scrive un tombstone e restituisce un `DeletedBundle` (Annulla). Mai cancellare record fuori da `repo.ts`.
- Operazioni distruttive (delete sottoalbero, import, restore, riparazione) creano prima uno snapshot.
- Impostazioni del dispositivo in `db.local` (mai esportate); dati condivisibili in `db.meta`.
- ID seed stabili `seed:<slug>`; ID utente `crypto.randomUUID()`.

## Comandi
- `npm run dev` · `npm test` · `npm run e2e` · `npm run build` · `npm run typecheck`
- Desktop: `npm run desktop` · `npm run e2e:desktop` · `npm run dist:win` (exe in `release/`)
- Il codice dell'app non deve dipendere da Electron: solo `src/core/desktop.ts` conosce il ponte, sempre opzionale.
- Test obbligatori dopo ogni milestone (`tests/`, Vitest + fake-indexeddb, ambiente node).
