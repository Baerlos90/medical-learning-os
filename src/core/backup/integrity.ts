import type { DbDump, SkillEdge } from '../db/types';
import { wouldCreatePrereqCycle } from '../db/tree';

/** Controllo e riparazione dell'integrità referenziale di un dump (import, merge). */

export interface Issue {
  table: string;
  id: string;
  problem: string;
}

const dupIds = (table: string, rows: { id: string }[], out: Issue[]) => {
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.id)) out.push({ table, id: r.id, problem: 'ID duplicato' });
    seen.add(r.id);
  }
};

export function checkIntegrity(d: DbDump): Issue[] {
  const issues: Issue[] = [];
  dupIds('nodes', d.nodes, issues);
  dupIds('edges', d.edges, issues);
  dupIds('objectives', d.objectives, issues);
  dupIds('sources', d.sources, issues);
  dupIds('assessments', d.assessments, issues);
  dupIds('attachments', d.attachments, issues);

  const nodeIds = new Set(d.nodes.map((n) => n.id));
  const sourceIds = new Set(d.sources.map((s) => s.id));
  const parent = new Map(d.nodes.map((n) => [n.id, n.parentId]));

  for (const n of d.nodes) {
    if (n.parentId && !nodeIds.has(n.parentId))
      issues.push({ table: 'nodes', id: n.id, problem: 'Genitore inesistente' });
    for (const s of n.sourceIds)
      if (!sourceIds.has(s)) issues.push({ table: 'nodes', id: n.id, problem: `Fonte inesistente (${s})` });
    // ciclo genitoriale
    const seen = new Set<string>();
    let cur: string | null | undefined = n.id;
    while (cur) {
      if (seen.has(cur)) {
        issues.push({ table: 'nodes', id: n.id, problem: 'Ciclo nella gerarchia' });
        break;
      }
      seen.add(cur);
      cur = parent.get(cur);
    }
  }

  const accepted: SkillEdge[] = [];
  for (const e of d.edges) {
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target))
      issues.push({ table: 'edges', id: e.id, problem: 'Collegamento verso nodo inesistente' });
    else if (e.source === e.target) issues.push({ table: 'edges', id: e.id, problem: 'Autocollegamento' });
    else if (e.kind === 'prerequisite' && wouldCreatePrereqCycle(e.source, e.target, accepted))
      issues.push({ table: 'edges', id: e.id, problem: 'Ciclo tra prerequisiti' });
    else accepted.push(e);
  }

  for (const [table, rows] of [
    ['objectives', d.objectives],
    ['assessments', d.assessments],
    ['attachments', d.attachments],
  ] as const)
    for (const r of rows)
      if (!nodeIds.has(r.nodeId)) issues.push({ table, id: r.id, problem: 'Riferito a nodo inesistente' });

  const asmtNode = new Map(d.assessments.map((a) => [a.id, a.nodeId]));
  for (const a of d.attachments)
    if (a.assessmentId && asmtNode.get(a.assessmentId) !== a.nodeId)
      issues.push({ table: 'attachments', id: a.id, problem: 'Collegato a una verifica inesistente' });

  dupIds('activities', d.activities ?? [], issues);
  for (const a of d.activities ?? [])
    if (a.areaId && !nodeIds.has(a.areaId)) issues.push({ table: 'activities', id: a.id, problem: 'Area inesistente' });

  return issues;
}

const lastById = <T extends { id: string }>(rows: T[]): T[] => [...new Map(rows.map((r) => [r.id, r])).values()];

/** Ripara in modo conservativo: orfani → radice, riferimenti pendenti rimossi, cicli spezzati. */
export function repairDump(input: DbDump): DbDump {
  const d: DbDump = {
    nodes: lastById(input.nodes).map((n) => ({ ...n, sourceIds: [...n.sourceIds] })),
    edges: lastById(input.edges),
    objectives: lastById(input.objectives),
    sources: lastById(input.sources),
    assessments: lastById(input.assessments),
    attachments: lastById(input.attachments),
    meta: [...new Map(input.meta.map((m) => [m.key, m])).values()],
    tombstones: lastById(input.tombstones ?? []),
    activities: lastById(input.activities ?? []),
  };
  const nodeIds = new Set(d.nodes.map((n) => n.id));
  const sourceIds = new Set(d.sources.map((s) => s.id));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));

  for (const n of d.nodes) {
    if (n.parentId && !nodeIds.has(n.parentId)) n.parentId = null;
    n.sourceIds = [...new Set(n.sourceIds.filter((s) => sourceIds.has(s)))];
  }
  for (const n of d.nodes) {
    const seen = new Set<string>();
    let cur = n;
    while (cur.parentId) {
      if (seen.has(cur.id)) {
        cur.parentId = null;
        break;
      }
      seen.add(cur.id);
      const p = byId.get(cur.parentId);
      if (!p) break;
      cur = p;
    }
  }

  const edges: SkillEdge[] = [];
  for (const e of d.edges) {
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target) || e.source === e.target) continue;
    if (e.kind === 'prerequisite' && wouldCreatePrereqCycle(e.source, e.target, edges)) continue;
    edges.push(e);
  }
  d.edges = edges;
  d.objectives = d.objectives.filter((r) => nodeIds.has(r.nodeId));
  d.assessments = d.assessments.filter((r) => nodeIds.has(r.nodeId));
  const asmtNode = new Map(d.assessments.map((a) => [a.id, a.nodeId]));
  d.attachments = d.attachments
    .filter((r) => nodeIds.has(r.nodeId))
    .map((a) => (a.assessmentId && asmtNode.get(a.assessmentId) !== a.nodeId ? { ...a, assessmentId: null } : a));
  d.activities = d.activities.map((a) => (a.areaId && !nodeIds.has(a.areaId) ? { ...a, areaId: null } : a));
  return d;
}
