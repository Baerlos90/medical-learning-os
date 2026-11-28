import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/db/schema';
import { ancestorPath, childrenMap } from '../../core/db/tree';
import type { SkillNode } from '../../core/db/types';

/** Vista reattiva dell'albero condivisa da lista ed editor. */
export function useCurriculum() {
  const nodes = useLiveQuery(() => db.nodes.toArray(), []);
  const assessCounts = useLiveQuery(async () => {
    const m = new Map<string, number>();
    await db.assessments.each((a) => m.set(a.nodeId, (m.get(a.nodeId) ?? 0) + 1));
    return m;
  }, []);

  return useMemo(() => {
    const list = nodes ?? [];
    const byId = new Map(list.map((n) => [n.id, n]));
    const kids = childrenMap(list);
    const roots = kids.get(null) ?? [];
    const rootHue = new Map(roots.map((r, i) => [r.id, (i * 47 + 32) % 360]));
    const hueOf = (id: string) => rootHue.get(ancestorPath(id, byId)[0]?.id ?? '') ?? 40;
    const pathLabel = (n: SkillNode) =>
      ancestorPath(n.id, byId)
        .slice(0, -1)
        .map((a) => a.title)
        .join(' › ');
    return { loading: nodes === undefined, nodes: list, byId, kids, roots, hueOf, pathLabel, assessCounts: assessCounts ?? new Map<string, number>() };
  }, [nodes, assessCounts]);
}

export type Curriculum = ReturnType<typeof useCurriculum>;
