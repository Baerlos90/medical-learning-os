import { db } from '../db/schema';
import type { Activity, Objective, SkillEdge, SkillNode, Source } from '../db/types';
import { nowIso } from '../util/id';
import { descendantIds, wouldCreatePrereqCycle } from '../db/tree';
import { createSnapshot } from '../backup/snapshots';
import { CURRICULUM, SEED_ACTIVITIES, SEED_EDGES, SEED_SOURCES, SEED_VERSION, type SeedNode } from './curriculum';
import { CATALOG, V1_CURRICULUM, V1_EDGES, V1_SOURCES, findV1, type V1Node } from './legacy-v1';

export const seedId = (slug: string) => `seed:${slug}`;
export const AREA_IDS = CURRICULUM.map((a) => seedId(a.slug));

interface SeedRecords {
  nodes: SkillNode[];
  objectives: Objective[];
  edges: SkillEdge[];
  sources: Source[];
  activities: Activity[];
}

const node = (id: string, parentId: string | null, title: string, order: number, ts: string, extra: Partial<SkillNode> = {}): SkillNode => ({
  id,
  parentId,
  title,
  description: '',
  tags: [],
  timeCritical: false,
  status: 'draft',
  order,
  sourceIds: [],
  weight: null,
  focus: false,
  createdAt: ts,
  updatedAt: ts,
  ...extra,
});

const edge = (from: string, to: string, kind: SkillEdge['kind'], ts: string): SkillEdge => ({
  id: seedId(`edge.${kind}.${from}.${to}`),
  source: seedId(from),
  target: seedId(to),
  kind,
  note: 'Suggerito dal curriculum iniziale',
  createdAt: ts,
  updatedAt: ts,
});

const source = (s: { slug: string; title: string; publisher?: string; year?: number; url?: string; page?: string; notes: string }, ts: string): Source => ({
  id: seedId(`source.${s.slug}`),
  title: s.title,
  publisher: s.publisher ?? '',
  year: s.year ?? null,
  url: s.url ?? '',
  page: s.page ?? '',
  version: '',
  verifiedAt: null,
  epistemicStatus: 'unverified',
  notes: s.notes,
  createdAt: ts,
  updatedAt: ts,
});

/** Curriculum 2031 completo come record del database. */
export function buildSeedRecords(ts = nowIso()): SeedRecords {
  const nodes: SkillNode[] = [];
  const objectives: Objective[] = [];
  const walk = (list: SeedNode[], parentId: string | null) =>
    list.forEach((s, order) => {
      const id = seedId(s.slug);
      nodes.push(
        node(id, parentId, s.title, order, ts, {
          description: s.description ?? '',
          tags: s.tags ?? [],
          timeCritical: s.timeCritical ?? false,
          weight: parentId === null ? (s.weight ?? null) : null,
        }),
      );
      (s.objectives ?? []).forEach((text, i) =>
        objectives.push({ id: seedId(`obj.${s.slug}.${i}`), nodeId: id, text, order: i, achievedAt: null, createdAt: ts, updatedAt: ts }),
      );
      if (s.children) walk(s.children, id);
    });
  walk(CURRICULUM, null);

  const edges = SEED_EDGES.map((e) => edge(e.from, e.to, e.kind, ts));
  const sources = SEED_SOURCES.map((s) => source(s, ts));
  for (const s of SEED_SOURCES)
    for (const slug of s.linkTo) nodes.find((n) => n.id === seedId(slug))?.sourceIds.push(seedId(`source.${s.slug}`));

  const activities: Activity[] = SEED_ACTIVITIES.map((a) => ({
    id: seedId(`activity.${a.slug}`),
    title: a.title,
    kind: a.kind,
    areaId: seedId(a.area),
    provider: a.provider,
    startDate: a.startDate,
    endDate: a.endDate,
    status: a.status,
    url: a.url,
    notes: a.notes,
    createdAt: ts,
    updatedAt: ts,
  }));
  return { nodes, objectives, edges, sources, activities };
}

const SEED_TABLES = () => [db.nodes, db.objectives, db.edges, db.sources, db.activities, db.meta, db.tombstones];

/** Prima apertura: carica il curriculum 2031. Non tocca mai un archivio già popolato. */
export async function ensureSeeded(): Promise<boolean> {
  return db.transaction('rw', SEED_TABLES(), async () => {
    if (await db.meta.get('seedVersion')) return false;
    if ((await db.nodes.count()) > 0) {
      await db.meta.put({ key: 'seedVersion', value: SEED_VERSION });
      return false;
    }
    const r = buildSeedRecords();
    await db.nodes.bulkAdd(r.nodes);
    await db.objectives.bulkAdd(r.objectives);
    await db.edges.bulkAdd(r.edges);
    await db.sources.bulkAdd(r.sources);
    await db.activities.bulkAdd(r.activities);
    await db.meta.put({ key: 'seedVersion', value: SEED_VERSION });
    return true;
  });
}

// ───────────── Migrazione del curriculum v1 → 2031 ─────────────

function v1Index() {
  const map = new Map<string, V1Node>();
  const walk = (list: V1Node[]) =>
    list.forEach((n) => {
      map.set(seedId(n.slug), n);
      if (n.children) walk(n.children);
    });
  walk(V1_CURRICULUM);
  return map;
}

/**
 * Archivi creati con la v0.1–v0.2: sostituisce i nodi del vecchio curriculum MAI modificati con il curriculum 2031.
 * Tutto ciò che hai toccato (testi, obiettivi, verifiche, allegati, figli tuoi) resta, con i suoi antenati.
 * Snapshot prima; eliminazioni con tombstone.
 */
export async function upgradeSeed(): Promise<{ removed: number; added: number } | null> {
  if ((await db.meta.get('seedVersion'))?.value !== 1) return null;
  await createSnapshot('Prima del passaggio al curriculum 2031', 'operation');
  return db.transaction('rw', [...SEED_TABLES(), db.assessments, db.attachments], async () => {
    const ts = nowIso();
    const v1 = v1Index();
    const all = await db.nodes.toArray();
    const byId = new Map(all.map((n) => [n.id, n]));
    const withContent = new Set([
      ...(await db.objectives.toArray()).map((o) => o.nodeId),
      ...(await db.assessments.toArray()).map((a) => a.nodeId),
      ...(await db.attachments.toArray()).map((a) => a.nodeId),
    ]);
    const v1SourceIds = new Set(V1_SOURCES.map((s) => seedId(`source.${s.slug}`)));
    const touched = (n: SkillNode) => {
      const o = v1.get(n.id)!;
      return (
        n.title !== o.title ||
        n.description.trim() !== '' ||
        n.status !== 'draft' ||
        n.timeCritical !== (o.timeCritical ?? false) ||
        [...n.tags].sort().join() !== [...(o.tags ?? [])].sort().join() ||
        n.sourceIds.some((s) => !v1SourceIds.has(s)) ||
        withContent.has(n.id)
      );
    };
    const keep = new Set<string>();
    const keepWithAncestors = (id: string) => {
      let cur = byId.get(id);
      while (cur && !keep.has(cur.id)) {
        keep.add(cur.id);
        cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      }
    };
    for (const n of all) if (!v1.has(n.id) || touched(n)) keepWithAncestors(n.id);
    const remove = all.filter((n) => v1.has(n.id) && !keep.has(n.id)).map((n) => n.id);
    const removeSet = new Set(remove);

    const tomb = (table: 'nodes' | 'edges' | 'sources', ids: string[]) =>
      db.tombstones.bulkPut(ids.map((recordId) => ({ id: `${table}:${recordId}`, table, recordId, deletedAt: ts })));
    const edgeIds = (await db.edges.toArray()).filter((e) => removeSet.has(e.source) || removeSet.has(e.target)).map((e) => e.id);
    await db.edges.bulkDelete(edgeIds);
    await tomb('edges', edgeIds);
    await db.nodes.bulkDelete(remove);
    await tomb('nodes', remove);
    for (const a of await db.activities.toArray())
      if (a.areaId && removeSet.has(a.areaId)) await db.activities.update(a.id, { areaId: null, updatedAt: ts });

    // Fonti v1 non modificate e non più collegate: rimosse
    const stillLinked = new Set((await db.nodes.toArray()).flatMap((n) => n.sourceIds));
    const oldSources = (await db.sources.bulkGet([...v1SourceIds])).filter(
      (s): s is Source => !!s && s.createdAt === s.updatedAt && !stillLinked.has(s.id),
    );
    await db.sources.bulkDelete(oldSources.map((s) => s.id));
    await tomb('sources', oldSources.map((s) => s.id));

    const added = await insertMissing(buildSeedRecords(ts));
    await db.meta.put({ key: 'seedVersion', value: SEED_VERSION });
    return { removed: remove.length, added: added.nodes };
  });
}

// ───────────── Reinserimento e catalogo ─────────────

/** Inserisce i record seed mancanti (dentro una transazione aperta dal chiamante). */
async function insertMissing(r: SeedRecords) {
  const existingNodes = new Set(await db.nodes.toCollection().primaryKeys());
  const existingSources = new Set(await db.sources.toCollection().primaryKeys());
  const existingEdges = await db.edges.toArray();
  const allNodes = await db.nodes.toArray();

  const nodes: SkillNode[] = [];
  const available = new Set(existingNodes);
  for (const n of r.nodes) {
    if (available.has(n.id) || (n.parentId && !available.has(n.parentId))) continue;
    const siblings = allNodes.filter((x) => x.parentId === n.parentId).length;
    nodes.push({ ...n, order: n.order + siblings });
    available.add(n.id);
  }
  const addedNodeIds = new Set(nodes.map((n) => n.id));
  const sources = r.sources.filter((s) => !existingSources.has(s.id));
  const sourceOk = new Set([...existingSources, ...sources.map((s) => s.id)]);
  for (const n of nodes) n.sourceIds = n.sourceIds.filter((s) => sourceOk.has(s));
  const objectives = r.objectives.filter((o) => addedNodeIds.has(o.nodeId));
  const edges: SkillEdge[] = [];
  for (const e of r.edges) {
    const pool = [...existingEdges, ...edges];
    if (!available.has(e.source) || !available.has(e.target)) continue;
    if (pool.some((x) => x.id === e.id || (x.kind === e.kind && x.source === e.source && x.target === e.target))) continue;
    if (e.kind === 'prerequisite' && wouldCreatePrereqCycle(e.source, e.target, pool)) continue;
    edges.push(e);
  }
  const existingActivities = new Set(await db.activities.toCollection().primaryKeys());
  const activities = r.activities
    .filter((a) => !existingActivities.has(a.id))
    .map((a) => ({ ...a, areaId: a.areaId && available.has(a.areaId) ? a.areaId : null }));

  await db.sources.bulkAdd(sources);
  await db.nodes.bulkAdd(nodes);
  await db.objectives.bulkAdd(objectives);
  await db.edges.bulkAdd(edges);
  await db.activities.bulkAdd(activities);
  // reinserimento esplicito: i tombstone di questi record non valgono più
  await db.tombstones.bulkDelete([
    ...sources.map((x) => `sources:${x.id}`),
    ...nodes.map((x) => `nodes:${x.id}`),
    ...objectives.map((x) => `objectives:${x.id}`),
    ...edges.map((x) => `edges:${x.id}`),
    ...activities.map((x) => `activities:${x.id}`),
  ]);
  return { nodes: nodes.length, edges: edges.length, sources: sources.length, objectives: objectives.length, activities: activities.length };
}

/** Reinserisce gli elementi del curriculum 2031 eliminati (azione esplicita). */
export async function addMissingSeed() {
  return db.transaction('rw', SEED_TABLES(), () => insertMissing(buildSeedRecords()));
}

export interface CatalogItem {
  slug: string;
  title: string;
  areaId: string;
  size: number;
  present: boolean;
}

const countV1 = (n?: V1Node): number => (n ? 1 + (n.children ?? []).reduce((s, x) => s + countV1(x), 0) : 1);

export async function listCatalog(): Promise<CatalogItem[]> {
  const ids = new Set(await db.nodes.toCollection().primaryKeys());
  return CATALOG.map((c) => {
    const v = findV1(c.slug);
    return { slug: c.slug, title: v?.title ?? c.title ?? c.slug, areaId: seedId(c.area), size: countV1(v), present: ids.has(seedId(c.slug)) };
  });
}

/** Innesta una disciplina del catalogo sotto la sua area (solo struttura, stato bozza). */
export async function addFromCatalog(slug: string): Promise<number> {
  const entry = CATALOG.find((c) => c.slug === slug);
  if (!entry) throw new Error('Voce di catalogo inesistente');
  return db.transaction('rw', SEED_TABLES(), async () => {
    const ts = nowIso();
    const parentId = seedId(entry.area);
    if (!(await db.nodes.get(parentId))) throw new Error("L'area di destinazione non esiste più");
    const root: V1Node = findV1(slug) ?? { slug, title: entry.title ?? slug };
    const nodes: SkillNode[] = [];
    const walk = (n: V1Node, parent: string, order: number) => {
      nodes.push(node(seedId(n.slug), parent, n.title, order, ts, { tags: n.tags ?? [], timeCritical: n.timeCritical ?? false }));
      (n.children ?? []).forEach((c, i) => walk(c, seedId(n.slug), i));
    };
    walk(root, parentId, 0);
    const ids = new Set(nodes.map((n) => n.id));
    const linked = V1_SOURCES.filter((s) => s.linkTo.some((l) => ids.has(seedId(l))));
    for (const s of linked)
      for (const l of s.linkTo) nodes.find((n) => n.id === seedId(l))?.sourceIds.push(seedId(`source.${s.slug}`));
    const r = await insertMissing({
      nodes,
      objectives: [],
      edges: V1_EDGES.map((e) => edge(e.from, e.to, e.kind, ts)),
      sources: linked.map((s) => source(s, ts)),
      activities: [],
    });
    return r.nodes;
  });
}

/** Tutti gli ID di un sottoalbero (per conteggi e progressi). */
export const subtree = (id: string, nodes: SkillNode[]) => [id, ...descendantIds(id, nodes)];
