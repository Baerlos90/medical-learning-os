import { db } from '../db/schema';
import type { SkillEdge, SkillNode, Source } from '../db/types';
import { nowIso } from '../util/id';
import { wouldCreatePrereqCycle } from '../db/tree';
import { CURRICULUM, SEED_EDGES, SEED_SOURCES, SEED_VERSION, type SeedNode } from './curriculum';

export const seedId = (slug: string) => `seed:${slug}`;

export function buildSeedRecords(ts = nowIso()) {
  const nodes: SkillNode[] = [];
  const walk = (list: SeedNode[], parentId: string | null) =>
    list.forEach((s, order) => {
      nodes.push({
        id: seedId(s.slug),
        parentId,
        title: s.title,
        description: '',
        tags: s.tags ?? [],
        timeCritical: s.timeCritical ?? false,
        status: 'draft',
        order,
        sourceIds: [],
        createdAt: ts,
        updatedAt: ts,
      });
      if (s.children) walk(s.children, seedId(s.slug));
    });
  walk(CURRICULUM, null);

  const edges: SkillEdge[] = SEED_EDGES.map((e) => ({
    id: seedId(`edge.${e.kind}.${e.from}.${e.to}`),
    source: seedId(e.from),
    target: seedId(e.to),
    kind: e.kind,
    note: 'Suggerito dal curriculum iniziale',
    createdAt: ts,
    updatedAt: ts,
  }));

  const sources: Source[] = SEED_SOURCES.map((s) => ({
    id: seedId(`source.${s.slug}`),
    title: s.title,
    publisher: '',
    year: null,
    url: '',
    page: '',
    version: '',
    verifiedAt: null,
    epistemicStatus: 'unverified',
    notes: s.notes,
    createdAt: ts,
    updatedAt: ts,
  }));
  for (const s of SEED_SOURCES)
    for (const slug of s.linkTo) nodes.find((n) => n.id === seedId(slug))?.sourceIds.push(seedId(`source.${s.slug}`));

  return { nodes, edges, sources };
}

/** Prima apertura: carica il curriculum iniziale. Non tocca mai un archivio già popolato. */
export async function ensureSeeded(): Promise<boolean> {
  return db.transaction('rw', db.nodes, db.edges, db.sources, db.meta, async () => {
    if (await db.meta.get('seedVersion')) return false;
    if ((await db.nodes.count()) > 0) {
      await db.meta.put({ key: 'seedVersion', value: SEED_VERSION });
      return false;
    }
    const { nodes, edges, sources } = buildSeedRecords();
    await db.nodes.bulkAdd(nodes);
    await db.edges.bulkAdd(edges);
    await db.sources.bulkAdd(sources);
    await db.meta.put({ key: 'seedVersion', value: SEED_VERSION });
    return true;
  });
}

/** Aggiunge solo i nodi/collegamenti/fonti del seed mancanti (azione esplicita dell'utente). */
export async function addMissingSeed(): Promise<{ nodes: number; edges: number; sources: number }> {
  return db.transaction('rw', [db.nodes, db.edges, db.sources, db.tombstones], async () => {
    const seed = buildSeedRecords();
    const existingNodes = new Set(await db.nodes.toCollection().primaryKeys());
    const existingSources = new Set(await db.sources.toCollection().primaryKeys());
    const existingEdges = await db.edges.toArray();

    // un nodo seed è aggiungibile solo se il genitore esiste (o viene aggiunto ora)
    const toAdd: SkillNode[] = [];
    const available = new Set(existingNodes);
    for (const n of seed.nodes) {
      if (available.has(n.id)) continue;
      if (n.parentId && !available.has(n.parentId)) continue;
      const siblings = (await db.nodes.toArray()).filter((x) => x.parentId === n.parentId);
      toAdd.push({ ...n, order: n.order + siblings.length, sourceIds: n.sourceIds.filter((s) => existingSources.has(s) || seed.sources.some((x) => x.id === s)) });
      available.add(n.id);
    }
    const srcAdd = seed.sources.filter((s) => !existingSources.has(s.id));
    const edgeAdd: SkillEdge[] = [];
    for (const e of seed.edges) {
      const all = [...existingEdges, ...edgeAdd];
      if (!available.has(e.source) || !available.has(e.target)) continue;
      if (all.some((x) => x.id === e.id || (x.kind === e.kind && x.source === e.source && x.target === e.target))) continue;
      if (e.kind === 'prerequisite' && wouldCreatePrereqCycle(e.source, e.target, all)) continue;
      edgeAdd.push(e);
    }
    await db.sources.bulkAdd(srcAdd);
    await db.nodes.bulkAdd(toAdd);
    await db.edges.bulkAdd(edgeAdd);
    // reinserimento esplicito: i tombstone di questi record non valgono più
    await db.tombstones.bulkDelete([
      ...srcAdd.map((x) => `sources:${x.id}`),
      ...toAdd.map((x) => `nodes:${x.id}`),
      ...edgeAdd.map((x) => `edges:${x.id}`),
    ]);
    return { nodes: toAdd.length, edges: edgeAdd.length, sources: srcAdd.length };
  });
}
