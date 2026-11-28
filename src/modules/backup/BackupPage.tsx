import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, Download, FileDown, FileUp, FolderSync, HardDrive, History, Moon, RotateCcw, Share2, ShieldAlert, Sprout, Sun, Trash2 } from 'lucide-react';
import { db } from '../../core/db/schema';
import { applyImport, exportBackup, markExported, parseBackup, repairArchive, verifyArchive, type ImportMode, type ParsedBackup } from '../../core/backup/backup';
import type { Issue } from '../../core/backup/integrity';
import {
  chooseAutoBackupFolder,
  disableAutoBackup,
  getAutoBackupState,
  isAutoBackupSupported,
  resumeAutoBackupPermission,
  runAutoBackup,
  type AutoBackupState,
} from '../../core/backup/autoBackup';
import { curriculumToMarkdown } from '../../core/backup/markdown';
import { dumpDb } from '../../core/backup/dump';
import { createSnapshot, deleteSnapshot, listSnapshots, restoreSnapshot } from '../../core/backup/snapshots';
import { addMissingSeed } from '../../core/seed/seed';
import { canShareFiles, isPersisted, requestPersistence, saveFile, storageEstimate } from '../../core/storage/persist';
import { daysSince, formatBytes, formatDate } from '../../core/util/id';
import { useFeedback } from '../../ui/feedback';
import type { Theme } from '../../app/theme';
import { getDesktop } from '../../core/desktop';

/** Versione desktop: dove sta l'archivio, con pulsante per aprire la cartella. */
function DesktopStorageInfo() {
  const desktop = getDesktop();
  const [info, setInfo] = useState<{ dataDir: string; portableData: boolean } | null>(null);
  useEffect(() => void desktop?.info().then(setInfo), [desktop]);
  if (!desktop || !info) return null;
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row">
        <span className="dot reviewed" />
        <span>
          Archivio su disco {info.portableData ? '(modalità chiavetta)' : ''}: <code style={{ fontSize: '0.8rem' }}>{info.dataDir}</code>
        </span>
        <button className="btn sm" onClick={() => void desktop.openDataDir()}>Apri</button>
      </div>
      <span className="faint">
        Per portare dati e programma su una chiavetta: crea una cartella «MedLearn-dati» accanto all’exe e importa lì un backup.
      </span>
    </div>
  );
}

const COUNT_LABEL: Record<string, string> = {
  nodes: 'Nodi',
  edges: 'Collegamenti',
  objectives: 'Obiettivi',
  assessments: 'Verifiche',
  sources: 'Fonti',
  attachments: 'Allegati',
};

const KIND_LABEL = { daily: 'giornaliero', operation: 'automatico', manual: 'manuale' } as const;

function AutoBackupCard() {
  const { act, toast } = useFeedback();
  const [st, setSt] = useState<AutoBackupState | null>(null);
  const tick = useLiveQuery(() => db.local.get('autoBackupLastAt'), []);
  const refresh = () => void getAutoBackupState().then(setSt);
  useEffect(refresh, [tick]);
  const supported = isAutoBackupSupported();
  const desktop = getDesktop();
  const RESULT: Record<string, string> = {
    written: 'Backup scritto nella cartella',
    unchanged: 'Nessuna modifica dall’ultimo backup automatico',
    'no-permission': 'Serve riconfermare l’accesso alla cartella',
    error: 'Errore di scrittura (vedi dettaglio)',
  };
  return (
    <section className="card">
      <div className="card-head">
        <FolderSync size={16} color="var(--ink-3)" />
        <h3 className="grow">Backup automatico su cartella</h3>
      </div>
      {!supported ? (
        <p className="faint" style={{ margin: 0 }}>
          Disponibile con Chrome o Edge su computer (Windows). Su iPhone/iPad usa «Condividi / Salva in File» dopo le sessioni di lavoro.
        </p>
      ) : !st?.folder ? (
        <>
          <p className="faint" style={{ marginTop: 0 }}>
            Scegli una cartella sincronizzata (es. OneDrive/MedLearn/Backup): l’app vi salva un file al giorno quando ci sono modifiche e conserva gli
            ultimi 14{desktop ? ', anche alla chiusura del programma' : ''}.
          </p>
          <button
            className="btn primary"
            onClick={() =>
              act(async () => {
                if (!(await chooseAutoBackupFolder())) return;
                const r = await runAutoBackup({ force: true });
                toast(r === 'written' ? 'Backup automatico attivato: primo file scritto' : RESULT[r] ?? r, r === 'written' ? 'ok' : 'err');
                refresh();
              })
            }
          >
            <FolderSync size={16} /> Scegli cartella…
          </button>
        </>
      ) : (
        <div className="stack" style={{ gap: 6 }}>
          <div className="row">
            <span className={`dot ${st.permission === 'granted' ? 'reviewed' : 'outdated'}`} />
            <span>
              Cartella: <b>{st.folder}</b> · {st.permission === 'granted' ? 'attivo' : 'in pausa (permesso da riconfermare)'}
            </span>
          </div>
          <span className="faint">Ultimo: {st.lastAt ? `${formatDate(st.lastAt)} — ${st.lastFile}` : 'mai'}</span>
          {st.lastError && <span className="faint" style={{ color: 'var(--red)' }}>Ultimo errore: {st.lastError}</span>}
          <div className="row">
            {st.permission !== 'granted' && (
              <button className="btn primary sm" onClick={async () => { await resumeAutoBackupPermission(); refresh(); }}>
                Riattiva
              </button>
            )}
            <button className="btn sm" onClick={async () => { const r = await runAutoBackup({ force: true }); toast(RESULT[r] ?? r, r === 'written' ? 'ok' : 'info'); refresh(); }}>
              Esegui ora
            </button>
            <button className="btn ghost sm" onClick={() => act(async () => { if (await chooseAutoBackupFolder()) await runAutoBackup({ force: true }); refresh(); })}>
              Cambia cartella
            </button>
            {desktop && (
              <button className="btn ghost sm" onClick={() => act(() => desktop.openBackupDir())}>
                Apri cartella
              </button>
            )}
            <button className="btn ghost sm" onClick={async () => { await disableAutoBackup(); refresh(); }}>
              Disattiva
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function IntegrityCard() {
  const { act, confirm } = useFeedback();
  const [issues, setIssues] = useState<Issue[] | null>(null);
  return (
    <section className="card">
      <div className="card-head">
        <ShieldAlert size={16} color="var(--ink-3)" />
        <h3 className="grow">Integrità dell’archivio</h3>
        <button className="btn sm" onClick={async () => setIssues((await act(() => verifyArchive())) ?? null)}>
          Verifica
        </button>
      </div>
      {issues === null ? (
        <p className="faint" style={{ margin: 0 }}>Controlla riferimenti orfani, cicli e duplicati.</p>
      ) : issues.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--teal)' }}>✓ Nessun problema trovato.</p>
      ) : (
        <div>
          <b style={{ color: 'var(--amber)' }}>{issues.length} problemi</b>
          <div className="issues">
            {issues.slice(0, 50).map((i, k) => (
              <div key={k}>{i.table} · {i.id}: {i.problem}</div>
            ))}
          </div>
          <button
            className="btn primary sm"
            onClick={async () => {
              if (await confirm({ title: 'Riparare l’archivio?', body: 'Orfani → radice, riferimenti pendenti rimossi, cicli spezzati. Prima viene creato uno snapshot.', confirm: 'Ripara' }))
                setIssues((await act(() => repairArchive(), 'Archivio riparato')) ?? issues);
            }}
          >
            Ripara
          </button>
        </div>
      )}
    </section>
  );
}

export function BackupPage({ theme, toggleTheme }: { theme: Theme; toggleTheme: () => void }) {
  const { act, confirm, toast } = useFeedback();
  const counts = useLiveQuery(async () => {
    const entries = await Promise.all(Object.keys(COUNT_LABEL).map(async (t) => [t, await db.table(t).count()] as const));
    return Object.fromEntries(entries) as Record<string, number>;
  }, []);
  const lastExport = useLiveQuery(async () => ((await db.local.get('lastExportAt'))?.value as string | undefined) ?? null, []);
  const snapshots = useLiveQuery(() => listSnapshots(), []) ?? [];
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const fileInput = useRef<HTMLInputElement>(null);
  const share = canShareFiles();

  const refreshStorage = () => {
    isPersisted().then(setPersisted);
    storageEstimate().then(setEstimate);
  };
  useEffect(refreshStorage, [counts]);

  const doExport = (viaShare: boolean) =>
    act(async () => {
      const { filename, text } = await exportBackup();
      await saveFile(filename, text, 'application/json', viaShare);
      await markExported();
    }, 'Backup esportato');

  const doMarkdown = (viaShare: boolean) =>
    act(async () => {
      const md = curriculumToMarkdown(await dumpDb());
      await saveFile(`curriculum_${new Date().toISOString().slice(0, 10)}.md`, md, 'text/markdown', viaShare);
    }, 'Markdown esportato');

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const parsed = await act(async () => parseBackup(await f.text()));
    if (parsed) setPending(parsed);
    if (fileInput.current) fileInput.current.value = '';
  };

  const doImport = async () => {
    if (!pending) return;
    const repair = pending.issues.length > 0;
    const ok = await confirm({
      title: mode === 'replace' ? 'Sostituire tutti i dati?' : 'Unire il backup ai dati attuali?',
      body:
        (mode === 'replace'
          ? 'I dati attuali verranno sostituiti dal contenuto del file.'
          : 'I record con lo stesso ID verranno aggiornati se più recenti; il resto viene aggiunto.') +
        '\nPrima dell’import viene creato uno snapshot ripristinabile.' +
        (repair ? `\n${pending.issues.length} problemi di integrità verranno riparati automaticamente.` : ''),
      confirm: 'Importa',
      danger: mode === 'replace',
    });
    if (!ok) return;
    if (await act(() => applyImport(pending, mode, { repair }), 'Import completato')) setPending(null);
  };

  const days = daysSince(lastExport ?? null);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Backup e dati</h1>
        <span className="grow" />
        <button className="btn ghost mobile-only" onClick={toggleTheme}>
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} Tema
        </button>
      </div>

      <div className="grid2" style={{ alignItems: 'start' }}>
        <div>
          <section className="card">
            <div className="card-head">
              <HardDrive size={16} color="var(--ink-3)" />
              <h3 className="grow">Archivio locale</h3>
            </div>
            <div className="stats">
              {Object.entries(COUNT_LABEL).map(([k, l]) => (
                <div key={k} className="stat">
                  <b>{counts?.[k] ?? '–'}</b>
                  <span>{l}</span>
                </div>
              ))}
            </div>
            <div className="stack" style={{ marginTop: 12, gap: 6 }}>
              <DesktopStorageInfo />
              <div className="row" hidden={!!getDesktop()}>
                <span className={`dot ${persisted ? 'reviewed' : 'outdated'}`} />
                <span>
                  Storage persistente: <b>{persisted === null ? 'non supportato' : persisted ? 'attivo' : 'non concesso'}</b>
                </span>
                {persisted === false && (
                  <button className="btn sm" onClick={async () => { await requestPersistence(); refreshStorage(); }}>
                    Richiedi
                  </button>
                )}
              </div>
              {persisted === false && !getDesktop() && (
                <span className="faint">Il browser potrebbe cancellare i dati se manca spazio. Su iPhone installa l’app nella schermata Home; esporta comunque backup regolari.</span>
              )}
              {estimate && <span className="faint">Spazio usato: {formatBytes(estimate.usage)} di {formatBytes(estimate.quota)}</span>}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <Download size={16} color="var(--ink-3)" />
              <h3 className="grow">Esporta</h3>
            </div>
            <p className="muted" style={{ marginTop: 0 }}>
              Ultimo backup su file: <b>{lastExport ? `${formatDate(lastExport)}${days ? ` (${days} gg fa)` : ''}` : 'mai'}</b>.
              Salvalo fuori dal dispositivo (cloud, chiavetta).
            </p>
            <div className="row">
              <button className="btn primary" onClick={() => doExport(false)}>
                <FileDown size={16} /> Backup completo (JSON)
              </button>
              {share && (
                <button className="btn" onClick={() => doExport(true)}>
                  <Share2 size={16} /> Condividi / Salva in File
                </button>
              )}
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn" onClick={() => doMarkdown(false)}>
                <FileDown size={16} /> Curriculum in Markdown
              </button>
              {share && (
                <button className="btn ghost" onClick={() => doMarkdown(true)}>
                  <Share2 size={16} /> Condividi .md
                </button>
              )}
            </div>
            <p className="faint" style={{ marginBottom: 0 }}>Il JSON include allegati e checksum SHA-256 di integrità. Il Markdown è leggibile e stampabile.</p>
          </section>

          <AutoBackupCard />

          <section className="card">
            <div className="card-head">
              <FileUp size={16} color="var(--ink-3)" />
              <h3 className="grow">Importa</h3>
            </div>
            <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
            {!pending ? (
              <button className="btn" onClick={() => fileInput.current?.click()}>
                <FileUp size={16} /> Scegli file di backup…
              </button>
            ) : (
              <div className="stack">
                <div className="faint">
                  Backup del {formatDate(pending.exportedAt)} · schema v{pending.schemaVersion} · checksum{' '}
                  {pending.checksumOk === null ? 'assente' : pending.checksumOk ? '✓ integro' : '⚠ non corrisponde (file modificato)'}
                </div>
                <div className="stats">
                  {Object.entries(COUNT_LABEL).map(([k, l]) => (
                    <div key={k} className="stat">
                      <b>{pending.counts[k] ?? 0}</b>
                      <span>{l}</span>
                    </div>
                  ))}
                </div>
                {pending.issues.length > 0 && (
                  <div>
                    <b style={{ color: 'var(--amber)' }}>{pending.issues.length} problemi di integrità (verranno riparati):</b>
                    <div className="issues">
                      {pending.issues.slice(0, 50).map((i, k) => (
                        <div key={k}>
                          {i.table} · {i.id}: {i.problem}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="row">
                  <span className="label" style={{ margin: 0 }}>Modalità</span>
                  <div className="seg">
                    <button className={mode === 'merge' ? 'on' : ''} onClick={() => setMode('merge')}>Unisci</button>
                    <button className={mode === 'replace' ? 'on' : ''} onClick={() => setMode('replace')}>Sostituisci tutto</button>
                  </div>
                </div>
                <div className="row">
                  <button className="btn primary" onClick={doImport}>Importa</button>
                  <button className="btn ghost" onClick={() => setPending(null)}>Annulla</button>
                </div>
              </div>
            )}
          </section>
        </div>

        <div>
          <section className="card">
            <div className="card-head">
              <History size={16} color="var(--ink-3)" />
              <h3 className="grow">Snapshot interni</h3>
              <button className="btn sm" onClick={() => act(() => createSnapshot('Snapshot manuale', 'manual'), 'Snapshot creato')}>
                <Camera size={14} /> Crea ora
              </button>
            </div>
            <p className="faint" style={{ marginTop: 0 }}>
              Copie interne all’archivio: 7 giornaliere, 10 automatiche (prima di eliminazioni, import, ripristini), 5 manuali. Non sostituiscono il backup su file.
            </p>
            {snapshots.map((s) => (
              <div key={s.id} className="list-item" style={{ alignItems: 'center' }}>
                <div className="grow">
                  <div>{s.reason}</div>
                  <div className="faint">
                    <span className="chip" style={{ marginRight: 6 }}>{KIND_LABEL[s.kind ?? 'operation']}</span>
                    {formatDate(s.createdAt)} · {s.counts.nodes ?? 0} nodi · {s.counts.assessments ?? 0} verifiche
                    {s.bytes ? ` · allegati ${formatBytes(s.bytes)}` : ''}
                  </div>
                </div>
                <button
                  className="btn sm"
                  onClick={async () => {
                    if (await confirm({ title: 'Ripristinare questo snapshot?', body: `${s.reason}\n${formatDate(s.createdAt)}\nI dati attuali verranno salvati in un nuovo snapshot prima del ripristino.`, confirm: 'Ripristina' }))
                      act(() => restoreSnapshot(s.id), 'Snapshot ripristinato');
                  }}
                >
                  <RotateCcw size={14} /> Ripristina
                </button>
                <button className="btn ghost icon" aria-label="Elimina snapshot" onClick={() => act(() => deleteSnapshot(s.id))}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {!snapshots.length && <div className="empty">Nessuno snapshot</div>}
          </section>

          <IntegrityCard />

          <section className="card">
            <div className="card-head">
              <Sprout size={16} color="var(--ink-3)" />
              <h3 className="grow">Percorso 2031</h3>
            </div>
            <p className="faint" style={{ marginTop: 0 }}>
              Reinserisce aree, competenze, obiettivi e attività del percorso 2031 che hai eliminato. Non modifica nulla di esistente.
            </p>
            <button
              className="btn"
              onClick={async () => {
                const r = await act(() => addMissingSeed());
                if (r) toast(r.nodes + r.edges + r.sources ? `Aggiunti ${r.nodes} nodi, ${r.edges} collegamenti, ${r.sources} fonti` : 'Nulla da aggiungere: il percorso 2031 è già completo', 'ok');
              }}
            >
              <Sprout size={16} /> Aggiungi elementi mancanti
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
