import { useEffect, useState, type CSSProperties } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ChevronDown, ChevronRight, Hourglass, Library, Plus } from 'lucide-react';
import * as repo from '../../core/db/repo';
import type { SkillNode } from '../../core/db/types';
import { addFromCatalog, listCatalog } from '../../core/seed/seed';
import { useFeedback } from '../../ui/feedback';
import { MarkdownView } from '../../ui/Markdown';
import { go, href } from '../../app/route';
import { areaLetter, usePercorso, type Percorso } from './usePercorso';
import { ActivityList, FocusStar, ObjectiveCheck, ProgressBar, pct } from './parts';

function AddInline({ placeholder, onAdd, label }: { placeholder: string; onAdd: (text: string) => Promise<unknown>; label: string }) {
  const [text, setText] = useState('');
  const submit = async () => {
    if (!text.trim()) return;
    if ((await onAdd(text)) !== undefined) setText('');
  };
  return (
    <div className="row" style={{ flexWrap: 'nowrap', marginTop: 8 }}>
      <input className="input" value={text} placeholder={placeholder} aria-label={placeholder} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
      <button className="btn" onClick={submit} disabled={!text.trim()}>
        <Plus size={15} /> {label}
      </button>
    </div>
  );
}

function Competence({ n, p, open, toggle }: { n: SkillNode; p: Percorso; open: boolean; toggle: () => void }) {
  const { act } = useFeedback();
  const objs = p.objByNode.get(n.id) ?? [];
  const prog = p.progressOf(n.id);
  return (
    <div className="comp">
      <div className="comp-head">
        <FocusStar node={n} />
        <button className="comp-toggle" onClick={toggle} aria-expanded={open}>
          <span className="t">{n.title}</span>
          {n.timeCritical && <Hourglass size={14} color="var(--amber)" aria-label="Tempo-critica" />}
          <span className="mini">
            <ProgressBar p={prog} label={false} />
          </span>
          <span className="count">
            {prog.done}/{prog.total}
          </span>
          {open ? <ChevronDown size={16} color="var(--ink-3)" /> : <ChevronRight size={16} color="var(--ink-3)" />}
        </button>
      </div>
      {open && (
        <div className="comp-body">
          {objs.length === 0 && <p className="faint">Nessun obiettivo: aggiungine uno qui sotto.</p>}
          {objs.map((o) => (
            <ObjectiveCheck key={o.id} o={o} />
          ))}
          <AddInline placeholder="Nuovo obiettivo" label="Obiettivo" onAdd={(t) => act(() => repo.addObjective(n.id, t))} />
          <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
            <span className="faint">{n.description ? 'Con note' : ''}</span>
            <a className="btn ghost sm" href={href('curriculum', n.id)}>
              Note, verifiche, fonti e allegati →
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

function Branch({ n, p, depth, openSet, toggle }: { n: SkillNode; p: Percorso; depth: number; openSet: Set<string>; toggle: (id: string) => void }) {
  const children = p.kids.get(n.id) ?? [];
  if (children.length === 0) return <Competence n={n} p={p} open={openSet.has(n.id)} toggle={() => toggle(n.id)} />;
  const prog = p.progressOf(n.id);
  const own = p.objByNode.get(n.id) ?? [];
  return (
    <div className="group" style={{ marginLeft: depth > 1 ? 14 : 0 }}>
      <div className="group-head">
        <h3>{n.title}</h3>
        <span className="grow" />
        <span className="faint">
          {prog.done}/{prog.total} · {pct(prog)}%
        </span>
      </div>
      {n.description && <div className="group-note">{n.description}</div>}
      {own.map((o) => (
        <ObjectiveCheck key={o.id} o={o} />
      ))}
      {children.map((c) => (
        <Branch key={c.id} n={c} p={p} depth={depth + 1} openSet={openSet} toggle={toggle} />
      ))}
    </div>
  );
}

export function AreaPage({ id }: { id: string | null }) {
  const p = usePercorso();
  const { act, toast } = useFeedback();
  const node = id ? p.byId.get(id) : undefined;
  const [openSet, setOpenSet] = useState<Set<string>>(new Set());
  const catalog = useLiveQuery(() => listCatalog(), [p.nodes.length]) ?? [];
  const [weight, setWeight] = useState('');

  useEffect(() => {
    if (node) setWeight(node.weight?.toString() ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id, node?.weight]);
  useEffect(() => {
    // le competenze in focus partono aperte
    setOpenSet(new Set(p.nodes.filter((n) => n.focus).map((n) => n.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (p.loading) return <div className="page faint">Caricamento…</div>;
  if (!node)
    return (
      <div className="page">
        <a className="back" href={href('home')}>
          <ArrowLeft size={15} /> Percorso
        </a>
        <div className="empty">Area non trovata (forse eliminata).</div>
      </div>
    );

  const index = [...p.areas, ...p.others].findIndex((a) => a.node.id === node.id);
  const color = p.colorOf(node.id);
  const prog = p.progressOf(node.id);
  const children = p.kids.get(node.id) ?? [];
  const toggle = (nid: string) =>
    setOpenSet((s) => {
      const x = new Set(s);
      if (x.has(nid)) x.delete(nid);
      else x.add(nid);
      return x;
    });
  const leaves = p.nodes.filter((n) => (p.kids.get(n.id) ?? []).length === 0);
  const allOpen = () => setOpenSet(new Set(leaves.map((l) => l.id)));
  const areaCatalog = catalog.filter((c) => c.areaId === node.id);
  const saveWeight = () => {
    const v = weight.trim() === '' ? null : Number(weight);
    if (v === node.weight) return;
    act(() => repo.setAreaWeight(node.id, v), 'Peso aggiornato');
  };

  return (
    <div className="page" style={{ '--area': color } as CSSProperties}>
      <a className="back" href={href('home')}>
        <ArrowLeft size={15} /> Percorso
      </a>
      <section className="card" style={{ borderTop: `4px solid ${color}` }}>
        <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
          <span className="area-letter">{areaLetter(node.id, node.title)}</span>
          <div style={{ flex: 1, minWidth: 200 }}>
            <h1>{node.title}</h1>
            <div style={{ marginTop: 10 }}>
              <ProgressBar p={prog} color={color} />
            </div>
          </div>
          {!node.parentId && (
            <label className="row" style={{ gap: 6 }} title="Peso delle nuove attività formative in quest'area">
              <span className="label" style={{ margin: 0 }}>Peso</span>
              <input
                className="input weight-input"
                type="number"
                min={0}
                max={100}
                value={weight}
                placeholder="—"
                onChange={(e) => setWeight(e.target.value)}
                onBlur={saveWeight}
                onKeyDown={(e) => e.key === 'Enter' && saveWeight()}
                aria-label="Peso percentuale dell'area"
              />
              <span className="faint">%</span>
            </label>
          )}
        </div>
        {node.description && (
          <div style={{ marginTop: 12 }}>
            <MarkdownView text={node.description} />
          </div>
        )}
      </section>

      {index >= 0 && p.activities.some((a) => a.areaId === node.id) && (
        <>
          <div className="section-title">
            <h2>Attività formative</h2>
          </div>
          <ActivityList
            items={p.activities.filter((a) => a.areaId === node.id)}
            areas={p.areas.map((a) => a.node)}
            areaName={(aid) => p.byId.get(aid)?.title ?? ''}
            defaultArea={node.id}
          />
        </>
      )}

      <div className="section-title">
        <h2>Competenze</h2>
        <span className="grow" />
        <button className="btn ghost sm" onClick={allOpen}>Apri tutte</button>
        <button className="btn ghost sm" onClick={() => setOpenSet(new Set())}>Chiudi tutte</button>
      </div>
      <p className="faint" style={{ marginTop: -6 }}>Tocca una competenza per vedere i suoi obiettivi. ☆ = in focus adesso.</p>
      {children.length === 0 && <div className="empty">Nessuna competenza: aggiungine una qui sotto.</div>}
      {children.map((c) => (
        <Branch key={c.id} n={c} p={p} depth={1} openSet={openSet} toggle={toggle} />
      ))}
      <AddInline
        placeholder="Nuova competenza in quest'area"
        label="Competenza"
        onAdd={async (t) => {
          const n = await act(() => repo.createNode({ parentId: node.id, title: t }));
          if (n) setOpenSet((s) => new Set(s).add(n.id));
          return n;
        }}
      />

      {areaCatalog.length > 0 && (
        <>
          <div className="section-title">
            <Library size={18} color="var(--ink-3)" />
            <h2>Espandi l'area dal catalogo</h2>
          </div>
          <p className="faint" style={{ marginTop: -6 }}>Discipline pronte da aggiungere: arrivano come struttura in bozza, senza obiettivi.</p>
          <div className="row">
            {areaCatalog.map((c) =>
              c.present ? (
                <span key={c.slug} className="chip">✓ {c.title}</span>
              ) : (
                <button
                  key={c.slug}
                  className="chip"
                  style={{ cursor: 'pointer' }}
                  onClick={async () => {
                    const n = await act(() => addFromCatalog(c.slug));
                    if (n !== undefined) toast(`${c.title} aggiunta (${n} voci)`, 'ok');
                  }}
                >
                  <Plus size={12} /> {c.title}
                </button>
              ),
            )}
          </div>
        </>
      )}

      <p className="faint" style={{ marginTop: 28 }}>
        Per modificare la struttura (spostare, rinominare, collegare competenze) usa{' '}
        <a href={href('curriculum', node.id)} onClick={(e) => (e.preventDefault(), go('curriculum', node.id))}>
          Struttura
        </a>
        .
      </p>
    </div>
  );
}
