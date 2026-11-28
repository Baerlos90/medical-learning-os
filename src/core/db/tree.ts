import type { SkillEdge, SkillNode } from './types';

/** Helper puri sull'albero: nessun accesso al DB. */

export function childrenMap(nodes: SkillNode[]): Map<string | null, SkillNode[]> {
  const map = new Map<string | null, SkillNode[]>();
  for (const n of nodes) {
    const list = map.get(n.parentId) ?? [];
    list.push(n);
    map.set(n.parentId, list);
  }
  for (const list of map.values()) list.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return map;
}

export function descendantIds(rootId: string, nodes: SkillNode[]): string[] {
  const kids = childrenMap(nodes);
  const out: string[] = [];
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop()!;
    for (const c of kids.get(id) ?? []) {
      out.push(c.id);
      stack.push(c.id);
    }
  }
  return out;
}

export function ancestorPath(id: string, byId: Map<string, SkillNode>): SkillNode[] {
  const path: SkillNode[] = [];
  const seen = new Set<string>();
  let cur = byId.get(id);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    path.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return path;
}

export const depthOf = (id: string, byId: Map<string, SkillNode>) => ancestorPath(id, byId).length - 1;

/** True se aggiungere source→target creerebbe un ciclo tra i prerequisiti. */
export function wouldCreatePrereqCycle(source: string, target: string, edges: SkillEdge[]): boolean {
  if (source === target) return true;
  const out = new Map<string, string[]>();
  for (const e of edges) {
    if (e.kind !== 'prerequisite') continue;
    out.set(e.source, [...(out.get(e.source) ?? []), e.target]);
  }
  // ciclo se target raggiunge già source
  const stack = [target];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === source) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(out.get(cur) ?? []));
  }
  return false;
}
