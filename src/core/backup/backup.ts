import { z } from 'zod';
import { db } from '../db/schema';
import type { Attachment, DbDump, RecordTable, Tombstone } from '../db/types';
import { DataError } from '../db/repo';
import { nowIso } from '../util/id';
import { countDump, dumpDb, normalizeDump, replaceAll } from './dump';
import { checkIntegrity, repairDump, type Issue } from './integrity';
import { createSnapshot } from './snapshots';

export const BACKUP_FORMAT = 'medical-learning-os';
export const BACKUP_SCHEMA_VERSION = 3;
export const APP_VERSION = '0.3.0';

// ───────────── Schemi Zod (tolleranti: default per campi mancanti, chiavi ignote scartate) ─────────────

const ts = z.string().default(() => nowIso());
const status = z.enum(['draft', 'reviewed', 'outdated']).default('draft');

const NodeZ = z.object({
  id: z.string().min(1),
  parentId: z.string().nullable().default(null),
  title: z.string().trim().min(1),
  description: z.string().default(''),
  tags: z.array(z.string()).default([]),
  timeCritical: z.boolean().default(false),
  status,
  order: z.number().default(0),
  sourceIds: z.array(z.string()).default([]),
  weight: z.number().min(0).max(100).nullable().default(null),
  focus: z.boolean().default(false),
  createdAt: ts,
  updatedAt: ts,
});
const EdgeZ = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  kind: z.enum(['prerequisite', 'crosslink']),
  note: z.string().default(''),
  createdAt: ts,
  updatedAt: ts,
});
const ObjectiveZ = z.object({
  id: z.string().min(1),
  nodeId: z.string().min(1),
  text: z.string().trim().min(1),
  order: z.number().default(0),
  achievedAt: z.string().nullable().default(null),
  createdAt: ts,
  updatedAt: ts,
});
const SourceZ = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1),
  publisher: z.string().default(''),
  year: z.number().int().nullable().default(null),
  url: z.string().default(''),
  page: z.string().default(''),
  version: z.string().default(''),
  verifiedAt: z.string().nullable().default(null),
  epistemicStatus: z.enum(['unverified', 'verified', 'outdated', 'superseded']).default('unverified'),
  notes: z.string().default(''),
  createdAt: ts,
  updatedAt: ts,
});
const AssessmentZ = z.object({
  id: z.string().min(1),
  nodeId: z.string().min(1),
  type: z.enum(['free_recall', 'flashcard', 'visual_quiz', 'procedure', 'case', 'ddx', 'transfer']),
  prompt: z.string().default(''),
  answer: z.string().default(''),
  status,
  createdAt: ts,
  updatedAt: ts,
});
const AttachmentFileZ = z.object({
  id: z.string().min(1),
  nodeId: z.string().min(1),
  assessmentId: z.string().nullable().default(null),
  name: z.string().min(1),
  mime: z.string().default('application/octet-stream'),
  size: z.number().int().nonnegative(),
  dataBase64: z.string(),
  createdAt: ts,
  updatedAt: ts,
});
const MetaZ = z.object({ key: z.string().min(1), value: z.unknown() });
const RECORD_TABLES = ['nodes', 'edges', 'objectives', 'sources', 'assessments', 'attachments', 'activities'] as const;
const ActivityZ = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1),
  kind: z.enum(['master', 'course', 'congress', 'workshop', 'book', 'other']).default('other'),
  areaId: z.string().nullable().default(null),
  provider: z.string().default(''),
  startDate: z.string().nullable().default(null),
  endDate: z.string().nullable().default(null),
  status: z.enum(['planned', 'ongoing', 'done']).default('planned'),
  url: z.string().default(''),
  notes: z.string().default(''),
  createdAt: ts,
  updatedAt: ts,
});
const TombstoneZ = z.object({
  id: z.string().min(1),
  table: z.enum(RECORD_TABLES),
  recordId: z.string().min(1),
  deletedAt: z.string().min(1),
});

const BackupZ = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string(),
  appVersion: z.string().optional(),
  checksum: z.string().optional(),
  data: z.object({
    nodes: z.array(NodeZ).default([]),
    edges: z.array(EdgeZ).default([]),
    objectives: z.array(ObjectiveZ).default([]),
    sources: z.array(SourceZ).default([]),
    assessments: z.array(AssessmentZ).default([]),
    attachments: z.array(AttachmentFileZ).default([]),
    meta: z.array(MetaZ).default([]),
    tombstones: z.array(TombstoneZ).default([]),
    activities: z.array(ActivityZ).default([]),
  }),
});

// ───────────── Utility ─────────────

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const LOCAL_META_KEYS = new Set(['lastExportAt']);

// ───────────── Export ─────────────

export async function serializeDump(dump: DbDump): Promise<string> {
  const attachments = await Promise.all(
    dump.attachments.map(async ({ blob, ...rest }) => ({ ...rest, dataBase64: await blobToBase64(blob) })),
  );
  const data = { ...dump, attachments, meta: dump.meta.filter((m) => !LOCAL_META_KEYS.has(m.key)) };
  const checksum = await sha256(JSON.stringify(data));
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt: nowIso(),
      checksum,
      data,
    },
    null,
    1,
  );
}

export async function exportBackup(): Promise<{ filename: string; text: string }> {
  const text = await serializeDump(await dumpDb());
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '');
  return { filename: `medical-learning-os_${stamp}.json`, text };
}

export async function markExported(): Promise<void> {
  await db.local.put({ key: 'lastExportAt', value: nowIso() });
}

export async function lastExportAt(): Promise<string | null> {
  return ((await db.local.get('lastExportAt'))?.value as string | undefined) ?? null;
}

// ───────────── Import ─────────────

export interface ParsedBackup {
  dump: DbDump;
  exportedAt: string;
  schemaVersion: number;
  /** null = file senza checksum (es. generato/editato a mano) */
  checksumOk: boolean | null;
  issues: Issue[];
  counts: Record<string, number>;
}

export async function parseBackup(text: string): Promise<ParsedBackup> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new DataError('Il file non è un JSON valido');
  }
  const res = BackupZ.safeParse(raw);
  if (!res.success) {
    const first = res.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new DataError(`Formato backup non valido — ${first.join('; ')}`);
  }
  const b = res.data;
  if (b.schemaVersion > BACKUP_SCHEMA_VERSION)
    throw new DataError(`Backup creato da una versione più recente (schema ${b.schemaVersion}). Aggiorna l'app.`);

  const rawData = (raw as { data: unknown }).data;
  const checksumOk = b.checksum ? (await sha256(JSON.stringify(rawData))) === b.checksum : null;

  const attachments: Attachment[] = b.data.attachments.map(({ dataBase64, ...rest }) => {
    try {
      return { ...rest, blob: base64ToBlob(dataBase64, rest.mime) };
    } catch {
      throw new DataError(`Allegato corrotto: ${rest.name}`);
    }
  });
  const dump: DbDump = normalizeDump({ ...b.data, attachments, meta: b.data.meta.map((m) => ({ key: m.key, value: m.value })) });
  return {
    dump,
    exportedAt: b.exportedAt,
    schemaVersion: b.schemaVersion,
    checksumOk,
    issues: checkIntegrity(dump),
    counts: countDump(dump),
  };
}

type Stamped = { id: string; updatedAt: string };

function mergeRows<T extends Stamped>(local: T[], incoming: T[]): T[] {
  const map = new Map(local.map((r) => [r.id, r]));
  for (const r of incoming) {
    const cur = map.get(r.id);
    if (!cur || r.updatedAt > cur.updatedAt) map.set(r.id, r);
  }
  return [...map.values()];
}

/**
 * Merge last-write-wins per id, rispettando le eliminazioni:
 * un record viene scartato se esiste un tombstone più recente della sua ultima modifica.
 * I meta locali hanno la precedenza.
 */
export function mergeDumps(local: DbDump, incoming: DbDump): DbDump {
  const tombs = new Map<string, Tombstone>();
  for (const t of [...local.tombstones, ...incoming.tombstones]) {
    const cur = tombs.get(t.id);
    if (!cur || t.deletedAt > cur.deletedAt) tombs.set(t.id, t);
  }
  const alive = <T extends Stamped>(table: RecordTable, rows: T[]) =>
    rows.filter((r) => {
      const t = tombs.get(`${table}:${r.id}`);
      return !t || r.updatedAt > t.deletedAt;
    });
  const out: DbDump = {
    nodes: alive('nodes', mergeRows(local.nodes, incoming.nodes)),
    edges: alive('edges', mergeRows(local.edges, incoming.edges)),
    objectives: alive('objectives', mergeRows(local.objectives, incoming.objectives)),
    sources: alive('sources', mergeRows(local.sources, incoming.sources)),
    assessments: alive('assessments', mergeRows(local.assessments, incoming.assessments)),
    attachments: alive('attachments', mergeRows(local.attachments, incoming.attachments)),
    activities: alive('activities', mergeRows(local.activities, incoming.activities)),
    meta: [...local.meta, ...incoming.meta.filter((m) => !new Set(local.meta.map((x) => x.key)).has(m.key))],
    tombstones: [],
  };
  // tombstone superati da un record modificato dopo l'eliminazione non servono più
  const present = new Set(RECORD_TABLES.flatMap((t) => out[t].map((r) => `${t}:${r.id}`)));
  out.tombstones = [...tombs.values()].filter((t) => !present.has(t.id));
  return out;
}

export type ImportMode = 'replace' | 'merge';

/** Applica un backup già validato. Snapshot automatico prima di scrivere; scrittura atomica. */
export async function applyImport(
  parsed: ParsedBackup,
  mode: ImportMode,
  opts: { repair?: boolean } = {},
): Promise<Record<string, number>> {
  if (parsed.issues.length && !opts.repair)
    throw new DataError(`Il backup ha ${parsed.issues.length} problemi di integrità: importa con riparazione.`);
  const local = await dumpDb();
  await createSnapshot(mode === 'replace' ? 'Prima di importare (sostituzione)' : 'Prima di importare (unione)');
  const keepLocal = local.meta.filter((m) => LOCAL_META_KEYS.has(m.key));
  let next = mode === 'replace' ? { ...parsed.dump, meta: [...parsed.dump.meta.filter((m) => !LOCAL_META_KEYS.has(m.key)), ...keepLocal] } : mergeDumps(local, parsed.dump);
  next = repairDump(next);
  await replaceAll(next);
  return countDump(next);
}

// ───────────── Verifica dell'archivio corrente ─────────────

export async function verifyArchive(): Promise<Issue[]> {
  return checkIntegrity(await dumpDb());
}

/** Ripara l'archivio corrente (snapshot prima). Restituisce i problemi residui (attesi: 0). */
export async function repairArchive(): Promise<Issue[]> {
  await createSnapshot("Prima della riparazione dell'archivio");
  const fixed = repairDump(await dumpDb());
  await replaceAll(fixed);
  return checkIntegrity(fixed);
}
