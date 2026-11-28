import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Hourglass, Plus, Search } from 'lucide-react';
import type { Curriculum } from './useCurriculum';
import type { SkillNode } from '../../core/db/types';
import { ancestorPath } from '../../core/db/tree';
import { loadPref, savePref } from '../../app/theme';
import { go } from '../../app/route';

interface Props {
  cur: Curriculum;
  selectedId: string | null;
  onAddRoot: () => void;
}

export function NodeTree({ cur, selectedId, onAddRoot }: Props) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(loadPref<string[]>('treeOpen', [])));
  const [q, setQ] = useState('');
  const [onlyCritical, setOnlyCritical] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // Scorciatoia "/" per cercare (fuori dai campi di testo)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      savePref('treeOpen', [...n]);
      return n;
    });

  // Il percorso del nodo selezionato è sempre espanso
  const forced = useMemo(() => {
    const f = new Set<string>();
    if (selectedId) ancestorPath(selectedId, cur.byId).slice(0, -1).forEach((a) => f.add(a.id));
    return f;
  }, [selectedId, cur.byId]);

  // Filtro: nodi che corrispondono + i loro antenati
  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s && !onlyCritical) return null;
    const keep = new Set<string>();
    for (const n of cur.nodes) {
      const hit = (!s || n.title.toLowerCase().includes(s) || n.tags.some((t) => t.includes(s))) && (!onlyCritical || n.timeCritical);
      if (hit) ancestorPath(n.id, cur.byId).forEach((a) => keep.add(a.id));
    }
    return keep;
  }, [q, onlyCritical, cur.nodes, cur.byId]);

  const render = (n: SkillNode, depth: number): ReactNode => {
    if (visible && !visible.has(n.id)) return null;
    const children = cur.kids.get(n.id) ?? [];
    const isOpen = visible ? true : open.has(n.id) || forced.has(n.id);
    const hue = cur.hueOf(n.id);
    const ac = cur.assessCounts.get(n.id) ?? 0;
    return (
      <div key={n.id}>
        <div
          className={`tree-row ${depth === 0 ? 'root' : ''} ${selectedId === n.id ? 'sel' : ''}`}
          style={{ paddingLeft: 6 + depth * 16 }}
          onClick={() => go('curriculum', n.id)}
          role="treeitem"
          aria-selected={selectedId === n.id}
          aria-expanded={children.length ? isOpen : undefined}
        >
          <button
            className="caret"
            aria-label={isOpen ? 'Comprimi' : 'Espandi'}
            onClick={(e) => {
              e.stopPropagation();
              if (children.length) toggle(n.id);
            }}
          >
            {children.length ? isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} /> : null}
          </button>
          <span
            className={`sigil ${depth === 0 ? 'fill' : depth >= 2 ? 'small fill' : ''}`}
            style={{ color: `hsl(${hue} 45% 58%)` }}
          />
          <span className="t">{n.title}</span>
          <span className="meta">
            {n.timeCritical && <Hourglass size={13} color="var(--amber)" aria-label="Tempo-critica" />}
            {ac > 0 && <span title="Verifiche">✦{ac}</span>}
            {children.length > 0 && depth === 0 && <span>{children.length}</span>}
            <span className={`dot ${n.status}`} title={n.status} />
          </span>
        </div>
        {isOpen && children.map((c) => render(c, depth + 1))}
      </div>
    );
  };

  return (
    <div className="card tree-panel">
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={15} style={{ position: 'absolute', left: 9, top: 10, color: 'var(--ink-3)' }} />
          <input ref={searchRef} className="input" style={{ paddingLeft: 30 }} placeholder="Cerca competenza o #tag" title="Scorciatoia: tasto /" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca" />
        </div>
        <button className="btn primary icon" onClick={onAddRoot} title="Nuova disciplina" aria-label="Nuova disciplina">
          <Plus size={18} />
        </button>
      </div>
      <div className="row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
        <button className={`chip ${onlyCritical ? 'amber' : ''}`} style={{ cursor: 'pointer' }} onClick={() => setOnlyCritical((v) => !v)}>
          <Hourglass size={12} /> Tempo-critiche
        </button>
        <span className="faint">
          {cur.roots.length} discipline · {cur.nodes.length} nodi
        </span>
      </div>
      <div className="tree-scroll" role="tree">
        {cur.roots.map((r) => render(r, 0))}
        {visible && visible.size === 0 && <div className="empty">Nessun risultato</div>}
        {!cur.loading && cur.nodes.length === 0 && <div className="empty">Curriculum vuoto: crea la prima disciplina.</div>}
      </div>
    </div>
  );
}
