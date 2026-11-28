import { db } from '../db/schema';
import type { Snapshot, SnapshotKind } from '../db/types';
import { daysSince, newId, nowIso } from '../util/id';
import { attachmentBytes, countDump, dumpDb, fingerprint, normalizeDump, replaceAll } from './dump';

/**
 * Snapshot interni (dentro IndexedDB): rete di sicurezza contro errori, NON sostituiscono il backup su file.
 * Conservazione separata per categoria, così una raffica di eliminazioni non cancella i giornalieri.
 */
export const RETENTION: Record<SnapshotKind, number> = { daily: 7, operation: 10, manual: 5 };
export const MAX_SNAPSHOTS = RETENTION.daily + RETENTION.operation + RETENTION.manual;

export type SnapshotInfo = Omit<Snapshot, 'dump'>;

const info = ({ dump: _d, ...rest }: Snapshot): SnapshotInfo => rest;

export async function createSnapshot(reason: string, kind: SnapshotKind = 'operation'): Promise<SnapshotInfo> {
  const dump = await dumpDb();
  const snap: Snapshot = {
    id: newId(),
    createdAt: nowIso(),
    reason,
    kind,
    fingerprint: fingerprint(dump),
    bytes: attachmentBytes(dump),
    counts: countDump(dump),
    dump,
  };
  await db.snapshots.add(snap);
  await pruneSnapshots();
  return info(snap);
}

export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const all = await db.snapshots.orderBy('createdAt').reverse().toArray();
  return all.map(info);
}

export async function pruneSnapshots(): Promise<void> {
  const all = await db.snapshots.orderBy('createdAt').reverse().toArray();
  const seen: Record<SnapshotKind, number> = { daily: 0, operation: 0, manual: 0 };
  const drop: string[] = [];
  for (const s of all) {
    const k = s.kind ?? 'operation';
    if (++seen[k] > RETENTION[k]) drop.push(s.id);
  }
  if (drop.length) await db.snapshots.bulkDelete(drop);
}

export async function restoreSnapshot(id: string): Promise<void> {
  const snap = await db.snapshots.get(id);
  if (!snap) throw new Error('Snapshot non trovato');
  await createSnapshot('Prima del ripristino di uno snapshot', 'operation');
  await replaceAll(normalizeDump(snap.dump));
}

export async function deleteSnapshot(id: string): Promise<void> {
  await db.snapshots.delete(id);
}

/** Snapshot giornaliero all'avvio: solo se l'ultimo giornaliero ha >24 h e i dati sono cambiati. */
export async function maybeDailySnapshot(): Promise<boolean> {
  const all = await db.snapshots.orderBy('createdAt').reverse().toArray();
  const lastDaily = all.find((s) => s.kind === 'daily');
  const age = daysSince(lastDaily?.createdAt);
  if (age !== null && age < 1) return false;
  const fp = fingerprint(await dumpDb());
  if (all[0] && all[0].fingerprint === fp) return false;
  await createSnapshot('Snapshot automatico giornaliero', 'daily');
  return true;
}
