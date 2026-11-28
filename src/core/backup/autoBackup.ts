import { db } from '../db/schema';
import { nowIso } from '../util/id';
import { dumpDb, fingerprint } from './dump';
import { serializeDump } from './backup';
import { getDesktop, type DesktopBridge } from '../desktop';

/**
 * Backup automatico su una cartella scelta dall'utente (File System Access API: Chrome/Edge desktop).
 * Consigliato: una cartella sincronizzata (OneDrive, Google Drive) ⇒ copia fuori dal dispositivo.
 * Un file al giorno (sovrascritto nella giornata), conservati gli ultimi AUTO_KEEP.
 */

export const AUTO_KEEP = 14;
export const AUTO_MIN_INTERVAL_MS = 10 * 60 * 1000;
export const AUTO_FILE_RE = /^medical-learning-os_auto_\d{4}-\d{2}-\d{2}\.json$/;

type Perm = 'granted' | 'denied' | 'prompt';

/** Sottoinsieme di FileSystemDirectoryHandle usato qui (consente mock nei test). */
export interface DirHandle {
  name: string;
  queryPermission?(d: { mode: 'readwrite' }): Promise<Perm>;
  requestPermission?(d: { mode: 'readwrite' }): Promise<Perm>;
  getFileHandle(name: string, o: { create: boolean }): Promise<{ createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }>;
  values(): AsyncIterable<{ kind: string; name: string }>;
  removeEntry(name: string): Promise<void>;
}

declare global {
  interface Window {
    showDirectoryPicker?: (o?: { id?: string; mode?: 'read' | 'readwrite' }) => Promise<DirHandle>;
  }
}

export const isAutoBackupSupported = () =>
  !!getDesktop() || (typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function');

/** Versione desktop: la cartella è gestita dal processo principale (nessun permesso da riconfermare). */
function desktopDir(bridge: DesktopBridge, folder: string): DirHandle {
  return {
    name: folder,
    getFileHandle: async (name) => ({
      createWritable: async () => {
        const parts: string[] = [];
        return {
          write: async (d: string) => void parts.push(d),
          close: async () => void (await bridge.backupWrite(name, parts.join(''))),
        };
      },
    }),
    values: async function* () {
      for (const name of await bridge.backupList()) yield { kind: 'file', name };
    },
    removeEntry: async (name) => void (await bridge.backupRemove(name)),
  };
}

const getLocal = async <T>(key: string) => (await db.local.get(key))?.value as T | undefined;
const setLocal = (key: string, value: unknown) => db.local.put({ key, value });

/** L'handle reale si salva in IndexedDB (è clonabile); la copia in memoria evita letture ripetute e permette mock nei test. */
let memHandle: DirHandle | null = null;
const getHandle = async (): Promise<DirHandle | null> => {
  const bridge = getDesktop();
  if (bridge) {
    const folder = await bridge.backupGet();
    return folder ? desktopDir(bridge, folder) : null;
  }
  return memHandle ?? (memHandle = (await getLocal<DirHandle>('autoBackupDir')) ?? null);
};

export interface AutoBackupState {
  folder: string | null;
  permission: Perm | 'none';
  lastAt: string | null;
  lastFile: string | null;
  lastError: string | null;
}

export async function getAutoBackupState(): Promise<AutoBackupState> {
  const h = await getHandle();
  return {
    folder: h?.name ?? null,
    permission: h ? ((await h.queryPermission?.({ mode: 'readwrite' })) ?? 'granted') : 'none',
    lastAt: (await getLocal<string>('autoBackupLastAt')) ?? null,
    lastFile: (await getLocal<string>('autoBackupLastFile')) ?? null,
    lastError: (await getLocal<string>('autoBackupLastError')) ?? null,
  };
}

/** Da chiamare dentro un gesto dell'utente (click). Restituisce null se l'utente annulla. */
export async function chooseAutoBackupFolder(): Promise<string | null> {
  const bridge = getDesktop();
  if (bridge) {
    const folder = await bridge.backupChoose();
    if (!folder) return null;
    await setLocal('autoBackupDesktop', folder);
    await db.local.bulkDelete(['autoBackupFingerprint', 'autoBackupLastError']);
    return folder;
  }
  if (!window.showDirectoryPicker) throw new Error('Browser non compatibile (serve Chrome o Edge su computer)');
  try {
    const h = await window.showDirectoryPicker({ id: 'mlos-backup', mode: 'readwrite' });
    await setAutoBackupFolder(h);
    return h.name;
  } catch (e) {
    if ((e as Error).name === 'AbortError') return null;
    throw e;
  }
}

export async function setAutoBackupFolder(h: DirHandle, opts: { persist?: boolean } = {}): Promise<void> {
  memHandle = h;
  if (opts.persist !== false) await setLocal('autoBackupDir', h);
  await db.local.bulkDelete(['autoBackupFingerprint', 'autoBackupLastError']);
}

/** Da chiamare dentro un gesto dell'utente: il browser può chiedere conferma. */
export async function resumeAutoBackupPermission(): Promise<boolean> {
  const h = await getHandle();
  if (!h) return false;
  return ((await h.requestPermission?.({ mode: 'readwrite' })) ?? 'granted') === 'granted';
}

export async function disableAutoBackup(): Promise<void> {
  memHandle = null;
  await getDesktop()?.backupClear();
  await db.local.bulkDelete(['autoBackupDir', 'autoBackupDesktop', 'autoBackupFingerprint', 'autoBackupLastError']);
}

export type AutoResult = 'written' | 'unchanged' | 'throttled' | 'no-folder' | 'no-permission' | 'error';

let running = false;

export async function runAutoBackup(opts: { force?: boolean; ignoreThrottle?: boolean; now?: Date } = {}): Promise<AutoResult> {
  if (running) return 'throttled';
  running = true;
  try {
    const h = await getHandle();
    if (!h) return 'no-folder';
    if (((await h.queryPermission?.({ mode: 'readwrite' })) ?? 'granted') !== 'granted') return 'no-permission';
    const now = opts.now ?? new Date();
    const last = await getLocal<string>('autoBackupLastAt');
    if (!opts.force && !opts.ignoreThrottle && last && now.getTime() - Date.parse(last) < AUTO_MIN_INTERVAL_MS) return 'throttled';

    const dump = await dumpDb();
    const fp = fingerprint(dump);
    if (!opts.force && fp === (await getLocal<string>('autoBackupFingerprint'))) return 'unchanged';

    const name = `medical-learning-os_auto_${now.toISOString().slice(0, 10)}.json`;
    const text = await serializeDump(dump);
    const fh = await h.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(text);
    await w.close();

    const files: string[] = [];
    for await (const e of h.values()) if (e.kind === 'file' && AUTO_FILE_RE.test(e.name)) files.push(e.name);
    files.sort().reverse();
    for (const old of files.slice(AUTO_KEEP)) await h.removeEntry(old);

    await db.local.bulkPut([
      { key: 'autoBackupLastAt', value: nowIso() },
      { key: 'autoBackupLastFile', value: name },
      { key: 'autoBackupFingerprint', value: fp },
    ]);
    await db.local.delete('autoBackupLastError');
    return 'written';
  } catch (e) {
    await setLocal('autoBackupLastError', `${nowIso()} — ${(e as Error).message}`);
    return 'error';
  } finally {
    running = false;
  }
}

/** Data dell'ultimo backup fuori dall'archivio del browser (export manuale o automatico). */
export async function lastBackupAt(): Promise<string | null> {
  const a = await getLocal<string>('lastExportAt');
  const b = await getLocal<string>('autoBackupLastAt');
  return [a, b].filter((x): x is string => !!x).sort().pop() ?? null;
}
