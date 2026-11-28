import { db } from './schema';
import { descendantIds, wouldCreatePrereqCycle } from './tree';
import type {
  Activity,
  ActivityKind,
  ActivityStatus,
  Assessment,
  AssessmentType,
  Attachment,
  ContentStatus,
  DbDump,
  EdgeKind,
  Objective,
  RecordTable,
  SkillEdge,
  SkillNode,
  Source,
} from './types';
import { newId, nowIso } from '../util/id';
import { createSnapshot } from '../backup/snapshots';

/** Errore di validazione mostrabile all'utente. */
export class DataError extends Error {}

export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;

const req = (v: string, what = 'Il titolo') => {
  const t = v.trim();
  if (!t) throw new DataError(`${what} non può essere vuoto`);
  return t;
};
const cleanTags = (tags: string[]) => [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];

async function mustGetNode(id: string): Promise<SkillNode> {
  const n = await db.nodes.get(id);
  if (!n) throw new DataError('Nodo inesistente');
  return n;
}

// ───────────────────────── Eliminazioni: tombstone + pacchetto per "Annulla" ─────────────────────────

type BundleTables = 'nodes' | 'edges' | 'objectives' | 'sources' | 'assessments' | 'attachments' | 'activities';

/** Tutto ciò che un'eliminazione ha rimosso: permette l'Annulla senza toccare il resto dei dati. */
export interface DeletedBundle extends Partial<Pick<DbDump, BundleTables>> {
  sourceLinks?: { nodeId: string; sourceId: string }[];
  activityLinks?: { activityId: string; areaId: string }[];
}

const TOMB_TABLES = [db.tombstones];

async function tomb(table: RecordTable, ids: string[], at = nowIso()) {
  if (ids.length)
    await db.tombstones.bulkPut(ids.map((recordId) => ({ id: `${table}:${recordId}`, table, recordId, deletedAt: at })));
}

async function untomb(table: RecordTable, ids: string[]) {
  if (ids.length) await db.tombstones.bulkDelete(ids.map((id) => `${table}:${id}`));
}

export const bundleSize = (b: DeletedBundle) =>
  (b.nodes?.length ?? 0) + (b.edges?.length ?? 0) + (b.objectives?.length ?? 0) + (b.sources?.length ?? 0) +
  (b.assessments?.length ?? 0) + (b.attachments?.length ?? 0) + (b.activities?.length ?? 0);

/** Reinserisce un pacchetto eliminato, saltando ciò che non avrebbe più un riferimento valido. */
export async function undoDelete(b: DeletedBundle): Promise<void> {
  await db.transaction(
    'rw',
    [db.nodes, db.edges, db.objectives, db.sources, db.assessments, db.attachments, db.activities, db.tombstones],
    async () => {
      const ts = nowIso();
      if (b.sources?.length) {
        await db.sources.bulkPut(b.sources);
        await untomb('sources', b.sources.map((s) => s.id));
      }
      if (b.nodes?.length) {
        const restoring = new Set(b.nodes.map((n) => n.id));
        const existing = new Set(await db.nodes.toCollection().primaryKeys());
        const sources = new Set(await db.sources.toCollection().primaryKeys());
        await db.nodes.bulkPut(
          b.nodes.map((n) => ({
            ...n,
            parentId: n.parentId && (restoring.has(n.parentId) || existing.has(n.parentId)) ? n.parentId : null,
            sourceIds: n.sourceIds.filter((s) => sources.has(s)),
          })),
        );
        await untomb('nodes', [...restoring]);
      }
      const nodeIds = new Set(await db.nodes.toCollection().primaryKeys());
      const put = async <T extends { id: string }>(table: BundleTables, rows: T[] | undefined, ok: (r: T) => boolean) => {
        const valid = (rows ?? []).filter(ok);
        if (!valid.length) return;
        await db.table(table).bulkPut(valid);
        await untomb(table, valid.map((r) => r.id));
      };
      await put('edges', b.edges, (e) => nodeIds.has(e.source) && nodeIds.has(e.target));
      await put('objectives', b.objectives, (o) => nodeIds.has(o.nodeId));
      await put('assessments', b.assessments, (a) => nodeIds.has(a.nodeId));
      const asmt = new Set(await db.assessments.toCollection().primaryKeys());
      await put('attachments', b.attachments?.map((a) => ({ ...a, assessmentId: a.assessmentId && asmt.has(a.assessmentId) ? a.assessmentId : null })), (a) => nodeIds.has(a.nodeId));
      await put('activities', b.activities?.map((a) => ({ ...a, areaId: a.areaId && nodeIds.has(a.areaId) ? a.areaId : null })), () => true);
      for (const { activityId, areaId } of b.activityLinks ?? []) {
        const a = await db.activities.get(activityId);
        if (a && !a.areaId && nodeIds.has(areaId)) await db.activities.update(activityId, { areaId, updatedAt: ts });
      }
      for (const { nodeId, sourceId } of b.sourceLinks ?? []) {
        const n = await db.nodes.get(nodeId);
        if (n && !n.sourceIds.includes(sourceId) && (await db.sources.get(sourceId)))
          await db.nodes.update(nodeId, { sourceIds: [...n.sourceIds, sourceId], updatedAt: ts });
      }
    },
  );
}

// ───────────────────────── Nodi ─────────────────────────

export interface NodeInput {
  parentId: string | null;
  title: string;
  description?: string;
  tags?: string[];
  timeCritical?: boolean;
  status?: ContentStatus;
}

async function nextOrder(parentId: string | null): Promise<number> {
  const siblings = parentId
    ? await db.nodes.where('parentId').equals(parentId).toArray()
    : await db.nodes.filter((n) => n.parentId === null).toArray();
  return Math.max(-1, ...siblings.map((s) => s.order)) + 1;
}

export async function createNode(input: NodeInput): Promise<SkillNode> {
  return db.transaction('rw', db.nodes, async () => {
    if (input.parentId) await mustGetNode(input.parentId);
    const ts = nowIso();
    const node: SkillNode = {
      id: newId(),
      parentId: input.parentId,
      title: req(input.title),
      description: input.description ?? '',
      tags: cleanTags(input.tags ?? []),
      timeCritical: input.timeCritical ?? false,
      status: input.status ?? 'draft',
      order: await nextOrder(input.parentId),
      sourceIds: [],
      weight: null,
      focus: false,
      createdAt: ts,
      updatedAt: ts,
    };
    await db.nodes.add(node);
    return node;
  });
}

export type NodePatch = Partial<Pick<SkillNode, 'title' | 'description' | 'tags' | 'timeCritical' | 'status'>>;

export async function updateNode(id: string, patch: NodePatch): Promise<void> {
  const clean: Partial<SkillNode> = { ...patch, updatedAt: nowIso() };
  if (patch.title !== undefined) clean.title = req(patch.title);
  if (patch.tags) clean.tags = cleanTags(patch.tags);
  const n = await db.nodes.update(id, clean);
  if (!n) throw new DataError('Nodo inesistente');
}

export async function setFocus(id: string, focus: boolean): Promise<void> {
  const n = await db.nodes.update(id, { focus, updatedAt: nowIso() });
  if (!n) throw new DataError('Nodo inesistente');
}

/** Peso di un'area (solo radici), 0–100, o null per toglierla dalle aree del percorso. */
export async function setAreaWeight(id: string, weight: number | null): Promise<void> {
  const node = await mustGetNode(id);
  if (node.parentId) throw new DataError('Il peso si assegna solo alle aree principali');
  if (weight !== null && (!Number.isFinite(weight) || weight < 0 || weight > 100))
    throw new DataError('Il peso deve essere tra 0 e 100');
  await db.nodes.update(id, { weight: weight === null ? null : Math.round(weight), updatedAt: nowIso() });
}

export async function moveNode(id: string, newParentId: string | null): Promise<void> {
  await db.transaction('rw', db.nodes, async () => {
    const node = await mustGetNode(id);
    if (newParentId === node.parentId) return;
    if (newParentId) {
      await mustGetNode(newParentId);
      const all = await db.nodes.toArray();
      if (newParentId === id || descendantIds(id, all).includes(newParentId))
        throw new DataError('Impossibile spostare un nodo dentro se stesso o un suo discendente');
    }
    await db.nodes.update(id, { parentId: newParentId, order: await nextOrder(newParentId), updatedAt: nowIso() });
  });
}

export async function reorderNode(id: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.nodes, async () => {
    const node = await mustGetNode(id);
    const siblings = (await db.nodes.toArray())
      .filter((n) => n.parentId === node.parentId)
      .sort((a, b) => a.order - b.order);
    const i = siblings.findIndex((s) => s.id === id);
    const j = i + dir;
    if (j < 0 || j >= siblings.length) return;
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    const ts = nowIso();
    await Promise.all(siblings.map((s, k) => db.nodes.update(s.id, { order: k, updatedAt: ts })));
  });
}

export interface SubtreeStats {
  nodes: number;
  objectives: number;
  assessments: number;
  attachments: number;
  edges: number;
}

export async function subtreeStats(id: string): Promise<SubtreeStats> {
  const all = await db.nodes.toArray();
  const ids = [id, ...descendantIds(id, all)];
  const [objectives, assessments, attachments, edgesS, edgesT] = await Promise.all([
    db.objectives.where('nodeId').anyOf(ids).count(),
    db.assessments.where('nodeId').anyOf(ids).count(),
    db.attachments.where('nodeId').anyOf(ids).count(),
    db.edges.where('source').anyOf(ids).primaryKeys(),
    db.edges.where('target').anyOf(ids).primaryKeys(),
  ]);
  return { nodes: ids.length, objectives, assessments, attachments, edges: new Set([...edgesS, ...edgesT]).size };
}

/** Elimina nodo + discendenti + tutto ciò che li referenzia. Snapshot automatico se c'è contenuto. */
export async function deleteNode(id: string): Promise<DeletedBundle> {
  const node = await mustGetNode(id);
  const stats = await subtreeStats(id);
  if (stats.nodes > 1 || stats.objectives || stats.assessments || stats.attachments)
    await createSnapshot(`Prima di eliminare «${node.title}»`, 'operation');
  return db.transaction(
    'rw',
    [db.nodes, db.edges, db.objectives, db.assessments, db.attachments, db.activities, ...TOMB_TABLES],
    async () => {
      const all = await db.nodes.toArray();
      const ids = [id, ...descendantIds(id, all)];
      const linked = await db.activities.where('areaId').anyOf(ids).toArray();
      const edgeMap = new Map<string, SkillEdge>();
      for (const e of [...(await db.edges.where('source').anyOf(ids).toArray()), ...(await db.edges.where('target').anyOf(ids).toArray())])
        edgeMap.set(e.id, e);
      const bundle: DeletedBundle = {
        nodes: all.filter((n) => ids.includes(n.id)),
        edges: [...edgeMap.values()],
        objectives: await db.objectives.where('nodeId').anyOf(ids).toArray(),
        assessments: await db.assessments.where('nodeId').anyOf(ids).toArray(),
        attachments: await db.attachments.where('nodeId').anyOf(ids).toArray(),
        activityLinks: linked.map((a) => ({ activityId: a.id, areaId: a.areaId! })),
      };
      const at = nowIso();
      for (const a of linked) await db.activities.update(a.id, { areaId: null, updatedAt: at });
      for (const t of ['edges', 'objectives', 'assessments', 'attachments', 'nodes'] as const) {
        const rowIds = bundle[t]!.map((r) => r.id);
        await db.table(t).bulkDelete(rowIds);
        await tomb(t, rowIds, at);
      }
      return bundle;
    },
  );
}

// ───────────────────────── Collegamenti ─────────────────────────

export async function addEdge(source: string, target: string, kind: EdgeKind, note = ''): Promise<SkillEdge> {
  return db.transaction('rw', db.nodes, db.edges, async () => {
    if (source === target) throw new DataError('Un nodo non può collegarsi a se stesso');
    await mustGetNode(source);
    await mustGetNode(target);
    const edges = await db.edges.toArray();
    const dup = edges.some(
      (e) =>
        e.kind === kind &&
        ((e.source === source && e.target === target) ||
          (kind === 'crosslink' && e.source === target && e.target === source)),
    );
    if (dup) throw new DataError('Collegamento già presente');
    if (kind === 'prerequisite' && wouldCreatePrereqCycle(source, target, edges))
      throw new DataError('Questo prerequisito creerebbe un ciclo');
    const ts = nowIso();
    const edge: SkillEdge = { id: newId(), source, target, kind, note, createdAt: ts, updatedAt: ts };
    await db.edges.add(edge);
    return edge;
  });
}

export async function removeEdge(id: string): Promise<DeletedBundle> {
  return db.transaction('rw', db.edges, db.tombstones, async () => {
    const e = await db.edges.get(id);
    if (!e) return {};
    await db.edges.delete(id);
    await tomb('edges', [id]);
    return { edges: [e] };
  });
}

// ───────────────────────── Obiettivi ─────────────────────────

export async function addObjective(nodeId: string, text: string): Promise<Objective> {
  return db.transaction('rw', db.nodes, db.objectives, async () => {
    await mustGetNode(nodeId);
    const existing = await db.objectives.where('nodeId').equals(nodeId).toArray();
    const ts = nowIso();
    const o: Objective = {
      id: newId(),
      nodeId,
      text: req(text, "L'obiettivo"),
      order: Math.max(-1, ...existing.map((e) => e.order)) + 1,
      achievedAt: null,
      createdAt: ts,
      updatedAt: ts,
    };
    await db.objectives.add(o);
    return o;
  });
}

export async function updateObjective(id: string, text: string): Promise<void> {
  await db.objectives.update(id, { text: req(text, "L'obiettivo"), updatedAt: nowIso() });
}

/** Autovalutazione: segna (o toglie) un obiettivo come raggiunto. */
export async function setObjectiveAchieved(id: string, achieved: boolean): Promise<void> {
  const ts = nowIso();
  const n = await db.objectives.update(id, { achievedAt: achieved ? ts : null, updatedAt: ts });
  if (!n) throw new DataError('Obiettivo inesistente');
}

export async function removeObjective(id: string): Promise<DeletedBundle> {
  return db.transaction('rw', db.objectives, db.tombstones, async () => {
    const o = await db.objectives.get(id);
    if (!o) return {};
    await db.objectives.delete(id);
    await tomb('objectives', [id]);
    return { objectives: [o] };
  });
}

export async function moveObjective(id: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.objectives, async () => {
    const o = await db.objectives.get(id);
    if (!o) return;
    const list = (await db.objectives.where('nodeId').equals(o.nodeId).toArray()).sort((a, b) => a.order - b.order);
    const i = list.findIndex((x) => x.id === id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const ts = nowIso();
    await Promise.all(list.map((x, k) => db.objectives.update(x.id, { order: k, updatedAt: ts })));
  });
}

// ───────────────────────── Verifiche ─────────────────────────

export async function addAssessment(
  nodeId: string,
  init: { type: AssessmentType; prompt?: string; answer?: string },
): Promise<Assessment> {
  await mustGetNode(nodeId);
  const ts = nowIso();
  const a: Assessment = {
    id: newId(),
    nodeId,
    type: init.type,
    prompt: init.prompt ?? '',
    answer: init.answer ?? '',
    status: 'draft',
    createdAt: ts,
    updatedAt: ts,
  };
  await db.assessments.add(a);
  return a;
}

export async function updateAssessment(
  id: string,
  patch: Partial<Pick<Assessment, 'type' | 'prompt' | 'answer' | 'status'>>,
): Promise<void> {
  await db.assessments.update(id, { ...patch, updatedAt: nowIso() });
}

/** Elimina la verifica e le immagini/materiali a essa collegati. */
export async function removeAssessment(id: string): Promise<DeletedBundle> {
  return db.transaction('rw', db.assessments, db.attachments, db.tombstones, async () => {
    const a = await db.assessments.get(id);
    if (!a) return {};
    const atts = await db.attachments.where('assessmentId').equals(id).toArray();
    await db.attachments.bulkDelete(atts.map((x) => x.id));
    await db.assessments.delete(id);
    await tomb('attachments', atts.map((x) => x.id));
    await tomb('assessments', [id]);
    return { assessments: [a], attachments: atts };
  });
}

// ───────────────────────── Allegati ─────────────────────────

export async function addAttachment(nodeId: string, blob: Blob, name: string, assessmentId: string | null = null): Promise<Attachment> {
  await mustGetNode(nodeId);
  if (blob.size > MAX_ATTACHMENT_BYTES) throw new DataError('Allegato troppo grande (max 50 MB)');
  if (assessmentId) {
    const a = await db.assessments.get(assessmentId);
    if (!a || a.nodeId !== nodeId) throw new DataError('Verifica inesistente per questo nodo');
  }
  const ts = nowIso();
  const att: Attachment = {
    id: newId(),
    nodeId,
    assessmentId,
    name: req(name, 'Il nome file'),
    mime: blob.type || 'application/octet-stream',
    size: blob.size,
    blob,
    createdAt: ts,
    updatedAt: ts,
  };
  await db.attachments.add(att);
  return att;
}

export async function removeAttachment(id: string): Promise<DeletedBundle> {
  return db.transaction('rw', db.attachments, db.tombstones, async () => {
    const a = await db.attachments.get(id);
    if (!a) return {};
    await db.attachments.delete(id);
    await tomb('attachments', [id]);
    return { attachments: [a] };
  });
}

// ───────────────────────── Fonti ─────────────────────────

export type SourceInput = Partial<Omit<Source, 'id' | 'createdAt' | 'updatedAt'>> & { title: string };

export async function createSource(input: SourceInput): Promise<Source> {
  const ts = nowIso();
  const s: Source = {
    id: newId(),
    title: req(input.title),
    publisher: input.publisher ?? '',
    year: input.year ?? null,
    url: input.url ?? '',
    page: input.page ?? '',
    version: input.version ?? '',
    verifiedAt: input.verifiedAt ?? null,
    epistemicStatus: input.epistemicStatus ?? 'unverified',
    notes: input.notes ?? '',
    createdAt: ts,
    updatedAt: ts,
  };
  await db.sources.add(s);
  return s;
}

export async function updateSource(id: string, patch: Partial<Omit<Source, 'id' | 'createdAt'>>): Promise<void> {
  const clean = { ...patch, updatedAt: nowIso() };
  if (patch.title !== undefined) clean.title = req(patch.title);
  await db.sources.update(id, clean);
}

/** Elimina la fonte e la scollega da tutti i nodi (transazione unica). */
export async function deleteSource(id: string): Promise<DeletedBundle> {
  return db.transaction('rw', db.sources, db.nodes, db.tombstones, async () => {
    const s = await db.sources.get(id);
    if (!s) return {};
    const linked = await db.nodes.filter((n) => n.sourceIds.includes(id)).toArray();
    const ts = nowIso();
    for (const n of linked)
      await db.nodes.update(n.id, { sourceIds: n.sourceIds.filter((x) => x !== id), updatedAt: ts });
    await db.sources.delete(id);
    await tomb('sources', [id]);
    return { sources: [s], sourceLinks: linked.map((n) => ({ nodeId: n.id, sourceId: id })) };
  });
}

export async function linkSource(nodeId: string, sourceId: string): Promise<void> {
  await db.transaction('rw', db.nodes, db.sources, async () => {
    const n = await mustGetNode(nodeId);
    if (!(await db.sources.get(sourceId))) throw new DataError('Fonte inesistente');
    if (n.sourceIds.includes(sourceId)) return;
    await db.nodes.update(nodeId, { sourceIds: [...n.sourceIds, sourceId], updatedAt: nowIso() });
  });
}

export async function unlinkSource(nodeId: string, sourceId: string): Promise<void> {
  const n = await mustGetNode(nodeId);
  await db.nodes.update(nodeId, { sourceIds: n.sourceIds.filter((s) => s !== sourceId), updatedAt: nowIso() });
}

// ───────────────────────── Attività formative ─────────────────────────

export type ActivityInput = Partial<Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>> & { title: string };

const KINDS: ActivityKind[] = ['master', 'course', 'congress', 'workshop', 'book', 'other'];
const STATUSES: ActivityStatus[] = ['planned', 'ongoing', 'done'];
const isoDate = (d: string | null | undefined) => {
  if (!d) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new DataError('Data non valida (formato AAAA-MM-GG)');
  return d;
};

async function checkActivity(a: Partial<Activity>) {
  if (a.kind && !KINDS.includes(a.kind)) throw new DataError('Tipo di attività non valido');
  if (a.status && !STATUSES.includes(a.status)) throw new DataError('Stato non valido');
  if (a.areaId) await mustGetNode(a.areaId);
}

export async function createActivity(input: ActivityInput): Promise<Activity> {
  await checkActivity(input);
  const ts = nowIso();
  const a: Activity = {
    id: newId(),
    title: req(input.title),
    kind: input.kind ?? 'course',
    areaId: input.areaId ?? null,
    provider: input.provider ?? '',
    startDate: isoDate(input.startDate),
    endDate: isoDate(input.endDate),
    status: input.status ?? 'planned',
    url: input.url ?? '',
    notes: input.notes ?? '',
    createdAt: ts,
    updatedAt: ts,
  };
  await db.activities.add(a);
  return a;
}

export async function updateActivity(id: string, patch: Partial<Omit<Activity, 'id' | 'createdAt'>>): Promise<void> {
  await checkActivity(patch);
  const clean: Partial<Activity> = { ...patch, updatedAt: nowIso() };
  if (patch.title !== undefined) clean.title = req(patch.title);
  if (patch.startDate !== undefined) clean.startDate = isoDate(patch.startDate);
  if (patch.endDate !== undefined) clean.endDate = isoDate(patch.endDate);
  const n = await db.activities.update(id, clean);
  if (!n) throw new DataError('Attività inesistente');
}

export async function deleteActivity(id: string): Promise<DeletedBundle> {
  return db.transaction('rw', db.activities, db.tombstones, async () => {
    const a = await db.activities.get(id);
    if (!a) return {};
    await db.activities.delete(id);
    await tomb('activities', [id]);
    return { activities: [a] };
  });
}
