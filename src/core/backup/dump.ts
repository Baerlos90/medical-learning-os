import { db, DATA_TABLES } from '../db/schema';
import type { DbDump } from '../db/types';

export async function dumpDb(): Promise<DbDump> {
  return db.transaction('r', DATA_TABLES.map((t) => db.table(t)), async () => {
    const rows = await Promise.all(DATA_TABLES.map((t) => db.table(t).toArray()));
    return normalizeDump(Object.fromEntries(DATA_TABLES.map((t, i) => [t, rows[i]])) as Partial<DbDump>);
  });
}

/** Completa dump di versioni precedenti (snapshot v1: senza tombstone né assessmentId). */
export function normalizeDump(d: Partial<DbDump>): DbDump {
  return {
    nodes: (d.nodes ?? []).map((n) => ({ ...n, weight: n.weight ?? null, focus: n.focus ?? false })),
    edges: d.edges ?? [],
    objectives: (d.objectives ?? []).map((o) => ({ ...o, achievedAt: o.achievedAt ?? null })),
    sources: d.sources ?? [],
    assessments: d.assessments ?? [],
    attachments: (d.attachments ?? []).map((a) => ({ ...a, assessmentId: a.assessmentId ?? null })),
    meta: (d.meta ?? []).filter((m) => m.key !== 'lastExportAt'),
    tombstones: d.tombstones ?? [],
    activities: d.activities ?? [],
  };
}

export function countDump(d: DbDump): Record<string, number> {
  return Object.fromEntries(DATA_TABLES.map((t) => [t, d[t].length]));
}

/** Impronta economica dello stato dei dati: conteggi + ultima modifica. */
export function fingerprint(d: DbDump): string {
  let last = '';
  for (const t of ['nodes', 'edges', 'objectives', 'sources', 'assessments', 'attachments', 'activities'] as const)
    for (const r of d[t]) if (r.updatedAt > last) last = r.updatedAt;
  for (const t of d.tombstones) if (t.deletedAt > last) last = t.deletedAt;
  return `${JSON.stringify(countDump(d))}|${last}|${JSON.stringify(d.meta)}`;
}

export const attachmentBytes = (d: DbDump) => d.attachments.reduce((s, a) => s + (a.size || 0), 0);

/** Sostituisce interamente i dati in un'unica transazione: o tutto o niente. */
export async function replaceAll(input: DbDump): Promise<void> {
  const d = normalizeDump(input);
  await db.transaction('rw', DATA_TABLES.map((t) => db.table(t)), async () => {
    for (const t of DATA_TABLES) await db.table(t).clear();
    for (const t of DATA_TABLES) if (d[t].length) await db.table(t).bulkAdd(d[t]);
  });
}
