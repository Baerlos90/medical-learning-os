import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/db/schema';
import { childrenMap } from '../../core/db/tree';
import type { Activity, Objective, SkillNode } from '../../core/db/types';

/** Colore per area del percorso (per slug seed), altrimenti per posizione. */
const AREA_HUE: Record<string, number> = { 'seed:A': 12, 'seed:B': 196, 'seed:C': 282, 'seed:D': 150, 'seed:E': 40 };
export const areaColor = (id: string, index = 0) => `hsl(${AREA_HUE[id] ?? (index * 53 + 90) % 360} 55% 55%)`;
export const areaLetter = (id: string, title: string) => (id.startsWith('seed:') && id.length === 6 ? id.slice(5) : title.charAt(0).toUpperCase());

export interface Progress {
  total: number;
  done: number;
}

export interface AreaInfo {
  node: SkillNode;
  color: string;
  progress: Progress;
  competences: number;
  focus: SkillNode[];
  /** Primo obiettivo non raggiunto, nell'ordine dell'area (prima le competenze in focus). */
  next: { node: SkillNode; objective: Objective } | null;
}

export function usePercorso() {
  const nodes = useLiveQuery(() => db.nodes.toArray(), []);
  const objectives = useLiveQuery(() => db.objectives.toArray(), []);
  const activities = useLiveQuery(() => db.activities.toArray(), []);

  return useMemo(() => {
    const list = nodes ?? [];
    const kids = childrenMap(list);
    const byId = new Map(list.map((n) => [n.id, n]));
    const objByNode = new Map<string, Objective[]>();
    for (const o of objectives ?? []) objByNode.set(o.nodeId, [...(objByNode.get(o.nodeId) ?? []), o]);
    for (const l of objByNode.values()) l.sort((a, b) => a.order - b.order);

    /** Nodi del sottoalbero in ordine di lettura (DFS). */
    const ordered = (id: string): SkillNode[] => {
      const out: SkillNode[] = [];
      const visit = (n: SkillNode) => {
        out.push(n);
        for (const c of kids.get(n.id) ?? []) visit(c);
      };
      const root = byId.get(id);
      if (root) visit(root);
      return out;
    };

    const progressOf = (id: string): Progress => {
      let total = 0;
      let done = 0;
      for (const n of ordered(id))
        for (const o of objByNode.get(n.id) ?? []) {
          total++;
          if (o.achievedAt) done++;
        }
      return { total, done };
    };

    const roots = kids.get(null) ?? [];
    const infoOf = (node: SkillNode, index: number): AreaInfo => {
      const all = ordered(node.id);
      const focus = all.filter((n) => n.focus);
      const pick = (pool: SkillNode[]) => {
        for (const n of pool) {
          const o = (objByNode.get(n.id) ?? []).find((x) => !x.achievedAt);
          if (o) return { node: n, objective: o };
        }
        return null;
      };
      return {
        node,
        color: areaColor(node.id, index),
        progress: progressOf(node.id),
        competences: all.filter((n) => (objByNode.get(n.id) ?? []).length > 0).length,
        focus,
        next: pick(focus) ?? pick(all),
      };
    };

    const areas = roots.filter((r) => r.weight !== null).map(infoOf);
    const others = roots.filter((r) => r.weight === null).map((r, i) => infoOf(r, i + areas.length));
    const areaOf = (id: string): SkillNode | undefined => {
      let cur = byId.get(id);
      while (cur?.parentId) cur = byId.get(cur.parentId);
      return cur;
    };
    const focusAll = list.filter((n) => n.focus);

    return {
      loading: nodes === undefined || objectives === undefined,
      nodes: list,
      byId,
      kids,
      objByNode,
      activities: (activities ?? []) as Activity[],
      areas,
      others,
      focusAll,
      progressOf,
      areaOf,
      colorOf: (id: string) => {
        const root = areaOf(id);
        const i = roots.findIndex((r) => r.id === root?.id);
        return root ? areaColor(root.id, i) : 'var(--gold)';
      },
    };
  }, [nodes, objectives, activities]);
}

export type Percorso = ReturnType<typeof usePercorso>;
