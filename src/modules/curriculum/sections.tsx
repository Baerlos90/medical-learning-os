import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Download, ExternalLink, FileText, GitBranch, ImagePlus, Link2, Paperclip, Plus, Trash2, X } from 'lucide-react';
import { db } from '../../core/db/schema';
import * as repo from '../../core/db/repo';
import { descendantIds } from '../../core/db/tree';
import type { Attachment, AssessmentType, ContentStatus, SkillNode, Source } from '../../core/db/types';
import { ASSESSMENT_LABEL, EPISTEMIC_LABEL, STATUS_LABEL } from '../../core/db/types';
import { formatBytes, formatDate } from '../../core/util/id';
import { Picker, Segmented, TextArea, TextInput } from '../../ui/fields';
import { useFeedback } from '../../ui/feedback';
import { go } from '../../app/route';
import type { Curriculum } from './useCurriculum';

const STATUS_OPTS = (Object.keys(STATUS_LABEL) as ContentStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }));

// ───────────── Obiettivi ─────────────

export function ObjectivesSection({ node }: { node: SkillNode }) {
  const { act, removeWithUndo } = useFeedback();
  const items = useLiveQuery(() => db.objectives.where('nodeId').equals(node.id).sortBy('order'), [node.id]) ?? [];
  const [text, setText] = useState('');
  const add = async () => {
    if (!text.trim()) return;
    if (await act(() => repo.addObjective(node.id, text))) setText('');
  };
  return (
    <section className="card">
      <div className="card-head">
        <h3>Obiettivi di apprendimento</h3>
        <span className="faint grow">spunta = raggiunto (autovalutazione)</span>
        <span className="faint">{items.length}</span>
      </div>
      {items.map((o, i) => (
        <div key={o.id} className="list-item">
          <input
            type="checkbox"
            checked={!!o.achievedAt}
            onChange={(e) => act(() => repo.setObjectiveAchieved(o.id, e.target.checked))}
            title="Raggiunto (autovalutazione)"
            aria-label={`Raggiunto: ${o.text}`}
            style={{ marginTop: 11, width: 18, height: 18, accentColor: 'var(--teal)' }}
          />
          <div className="grow">
            <TextInput value={o.text} required ariaLabel="Obiettivo" onCommit={(v) => act(() => repo.updateObjective(o.id, v))} />
          </div>
          <button className="btn ghost icon" disabled={i === 0} onClick={() => act(() => repo.moveObjective(o.id, -1))} aria-label="Su">
            <ArrowUp size={15} />
          </button>
          <button className="btn ghost icon" disabled={i === items.length - 1} onClick={() => act(() => repo.moveObjective(o.id, 1))} aria-label="Giù">
            <ArrowDown size={15} />
          </button>
          <button className="btn ghost icon" onClick={() => removeWithUndo(() => repo.removeObjective(o.id), 'Obiettivo eliminato')} aria-label="Elimina obiettivo">
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <div className="row" style={{ marginTop: items.length ? 10 : 0, flexWrap: 'nowrap' }}>
        <input
          className="input"
          value={text}
          placeholder="Nuovo obiettivo (es. «Sapere eseguire…», «Riconoscere…»)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn" onClick={add} disabled={!text.trim()}>
          <Plus size={15} /> Aggiungi
        </button>
      </div>
    </section>
  );
}

// ───────────── Verifiche ─────────────

export function AssessmentsSection({ node }: { node: SkillNode }) {
  const { act, removeWithUndo } = useFeedback();
  const items = useLiveQuery(() => db.assessments.where('nodeId').equals(node.id).sortBy('createdAt'), [node.id]) ?? [];
  const [type, setType] = useState<AssessmentType>('free_recall');
  return (
    <section className="card">
      <div className="card-head">
        <h3>Verifiche</h3>
        <span className="faint grow">{items.length}</span>
        <span className="faint">Diventeranno unità di richiamo FSRS (Milestone 3)</span>
      </div>
      {items.map((a) => (
        <div key={a.id} className="list-item assess">
          <div className="grow stack" style={{ gap: 8 }}>
            <div className="row">
              <select className="select" style={{ width: 'auto' }} value={a.type} onChange={(e) => act(() => repo.updateAssessment(a.id, { type: e.target.value as AssessmentType }))} aria-label="Tipo di verifica">
                {Object.entries(ASSESSMENT_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
              <Segmented value={a.status} options={STATUS_OPTS} onChange={(status) => act(() => repo.updateAssessment(a.id, { status }))} />
              <span className="grow" />
              <button
                className="btn ghost icon"
                aria-label="Elimina verifica"
                onClick={() => removeWithUndo(() => repo.removeAssessment(a.id), 'Verifica eliminata')}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <TextArea value={a.prompt} rows={2} placeholder="Domanda, stimolo o consegna" onCommit={(prompt) => act(() => repo.updateAssessment(a.id, { prompt }))} />
            <AssessmentMedia nodeId={node.id} assessmentId={a.id} highlight={a.type === 'visual_quiz'} />
            <TextArea value={a.answer} rows={2} placeholder="Risposta attesa / criteri di correzione" onCommit={(answer) => act(() => repo.updateAssessment(a.id, { answer }))} />
          </div>
        </div>
      ))}
      <div className="row" style={{ marginTop: items.length ? 10 : 0 }}>
        <select className="select" style={{ width: 'auto' }} value={type} onChange={(e) => setType(e.target.value as AssessmentType)} aria-label="Tipo nuova verifica">
          {Object.entries(ASSESSMENT_LABEL).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <button className="btn" onClick={() => act(() => repo.addAssessment(node.id, { type }))}>
          <Plus size={15} /> Nuova verifica
        </button>
      </div>
    </section>
  );
}

// ───────────── Fonti ─────────────

export function SourcesSection({ node }: { node: SkillNode }) {
  const { act } = useFeedback();
  const sources = useLiveQuery(() => db.sources.toArray(), []) ?? [];
  const byId = new Map(sources.map((s) => [s.id, s]));
  const linked = node.sourceIds.map((id) => byId.get(id)).filter((s): s is Source => !!s);
  const available = sources.filter((s) => !node.sourceIds.includes(s.id));
  return (
    <section className="card">
      <div className="card-head">
        <h3>Fonti</h3>
        <span className="faint">{linked.length}</span>
      </div>
      {linked.map((s) => (
        <div key={s.id} className="list-item">
          <FileText size={16} style={{ marginTop: 3, color: 'var(--ink-3)' }} />
          <div className="grow">
            <a style={{ cursor: 'pointer' }} onClick={() => go('sources', s.id)}>{s.title}</a>
            <div className="faint">
              {[s.publisher, s.year, s.version && `v. ${s.version}`].filter(Boolean).join(' · ') || 'Dati bibliografici incompleti'}
            </div>
          </div>
          <span className={`chip ${s.epistemicStatus === 'verified' ? '' : 'amber'}`}>{EPISTEMIC_LABEL[s.epistemicStatus]}</span>
          {s.url && (
            <a className="btn ghost icon" href={s.url} target="_blank" rel="noreferrer noopener" aria-label="Apri link">
              <ExternalLink size={15} />
            </a>
          )}
          <button className="btn ghost icon" onClick={() => act(() => repo.unlinkSource(node.id, s.id))} aria-label="Scollega fonte">
            <X size={15} />
          </button>
        </div>
      ))}
      <div style={{ marginTop: linked.length ? 10 : 0 }}>
        <Picker
          items={available}
          label={(s) => s.title}
          sub={(s) => [s.publisher, s.year].filter(Boolean).join(' · ')}
          placeholder="Collega una fonte esistente o creane una nuova…"
          onPick={(s) => act(() => repo.linkSource(node.id, s.id))}
          onCreate={(title) =>
            act(async () => {
              const s = await repo.createSource({ title });
              await repo.linkSource(node.id, s.id);
            }, 'Fonte creata: completa i dati nella sezione Fonti')
          }
          createLabel={(q) => `+ Crea fonte «${q}» (da verificare)`}
        />
      </div>
    </section>
  );
}

// ───────────── Collegamenti ─────────────

export function LinksSection({ node, cur }: { node: SkillNode; cur: Curriculum }) {
  const { act, removeWithUndo } = useFeedback();
  const edges = useLiveQuery(
    async () => [...(await db.edges.where('source').equals(node.id).toArray()), ...(await db.edges.where('target').equals(node.id).toArray())],
    [node.id],
  ) ?? [];
  const others = useMemo(() => cur.nodes.filter((n) => n.id !== node.id), [cur.nodes, node.id]);
  const groups = [
    { key: 'req', title: 'Prerequisiti', hint: 'Competenze da padroneggiare prima', list: edges.filter((e) => e.kind === 'prerequisite' && e.target === node.id), other: (e: { source: string; target: string }) => e.source, add: (id: string) => repo.addEdge(id, node.id, 'prerequisite') },
    { key: 'unl', title: 'Propedeutica a', hint: 'Competenze che questa sblocca', list: edges.filter((e) => e.kind === 'prerequisite' && e.source === node.id), other: (e: { source: string; target: string }) => e.target, add: (id: string) => repo.addEdge(node.id, id, 'prerequisite') },
    { key: 'x', title: 'Collegamenti trasversali', hint: 'Relazioni tra discipline', list: edges.filter((e) => e.kind === 'crosslink'), other: (e: { source: string; target: string }) => (e.source === node.id ? e.target : e.source), add: (id: string) => repo.addEdge(node.id, id, 'crosslink') },
  ];
  return (
    <section className="card">
      <div className="card-head">
        <Link2 size={16} color="var(--ink-3)" />
        <h3 className="grow">Collegamenti</h3>
      </div>
      <div className="grid2">
        {groups.map((g) => (
          <div key={g.key} className="stack" style={{ gap: 6 }}>
            <div>
              <b style={{ fontSize: '0.9rem' }}>{g.title}</b>
              <div className="faint">{g.hint}</div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {g.list.map((e) => {
                const o = cur.byId.get(g.other(e));
                return (
                  <span key={e.id} className="chip" title={e.note}>
                    <a style={{ cursor: 'pointer', color: 'inherit' }} onClick={() => o && go('curriculum', o.id)}>{o?.title ?? '?'}</a>
                    <button aria-label="Rimuovi collegamento" onClick={() => removeWithUndo(() => repo.removeEdge(e.id), 'Collegamento rimosso')}>
                      <X size={12} />
                    </button>
                  </span>
                );
              })}
              {!g.list.length && <span className="faint">—</span>}
            </div>
            <Picker items={others} label={(n) => n.title} sub={cur.pathLabel} placeholder="+ aggiungi…" onPick={(n) => act(() => g.add(n.id))} />
          </div>
        ))}
      </div>
    </section>
  );
}

// ───────────── Allegati ─────────────

function useObjectUrl(a: Attachment | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!a || !a.mime.startsWith('image/')) return setUrl(null);
    const u = URL.createObjectURL(a.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [a]);
  return url;
}

function Thumb({ a }: { a: Attachment }) {
  const url = useObjectUrl(a);
  return url ? <img className="thumb" src={url} alt="" /> : <span className="thumb"><Paperclip size={16} /></span>;
}

function ImageTile({ a, onOpen, onRemove }: { a: Attachment; onOpen: (url: string) => void; onRemove: () => void }) {
  const url = useObjectUrl(a);
  return (
    <div className="img-tile">
      {url ? <img src={url} alt={a.name} onClick={() => onOpen(url)} /> : <span className="thumb">{a.name}</span>}
      <button aria-label={`Rimuovi ${a.name}`} onClick={onRemove}>
        <X size={12} />
      </button>
    </div>
  );
}

/** Immagini/materiali di una singola verifica (es. foto dermoscopica, tracciato ECG). */
function AssessmentMedia({ nodeId, assessmentId, highlight }: { nodeId: string; assessmentId: string; highlight: boolean }) {
  const { act, removeWithUndo } = useFeedback();
  const items = useLiveQuery(() => db.attachments.where('assessmentId').equals(assessmentId).sortBy('createdAt'), [assessmentId]) ?? [];
  const input = useRef<HTMLInputElement>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  if (!items.length && !highlight)
    return (
      <div>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        <button className="btn ghost sm" onClick={() => input.current?.click()}>
          <ImagePlus size={14} /> Immagine
        </button>
      </div>
    );
  async function addFiles(files: FileList | null) {
    for (const f of Array.from(files ?? [])) await act(() => repo.addAttachment(nodeId, f, f.name, assessmentId));
    if (input.current) input.current.value = '';
  }
  return (
    <div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
      <div className="img-grid">
        {items.map((a) => (
          <ImageTile key={a.id} a={a} onOpen={setZoom} onRemove={() => removeWithUndo(() => repo.removeAttachment(a.id), 'Immagine rimossa')} />
        ))}
        <button className="btn" style={{ width: 92, height: 92, flexDirection: 'column', justifyContent: 'center' }} onClick={() => input.current?.click()}>
          <ImagePlus size={18} />
          <span style={{ fontSize: '0.75rem' }}>Immagine</span>
        </button>
      </div>
      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)} role="dialog" aria-label="Immagine ingrandita">
          <img src={zoom} alt="" />
        </div>
      )}
    </div>
  );
}

function downloadBlob(a: Attachment) {
  const url = URL.createObjectURL(a.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = a.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function AttachmentsSection({ node }: { node: SkillNode }) {
  const { act, removeWithUndo } = useFeedback();
  const items = (useLiveQuery(() => db.attachments.where('nodeId').equals(node.id).sortBy('createdAt'), [node.id]) ?? []).filter((a) => !a.assessmentId);
  const input = useRef<HTMLInputElement>(null);
  const onFiles = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) await act(() => repo.addAttachment(node.id, f, f.name), `Allegato «${f.name}» salvato`);
    if (input.current) input.current.value = '';
  };
  return (
    <section className="card">
      <div className="card-head">
        <h3 className="grow">Allegati</h3>
        <span className="faint">Salvati nel dispositivo · max 50 MB ciascuno</span>
      </div>
      {items.map((a) => (
        <div key={a.id} className="list-item" style={{ alignItems: 'center' }}>
          <Thumb a={a} />
          <div className="grow">
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</div>
            <div className="faint">{formatBytes(a.size)} · {formatDate(a.createdAt)}</div>
          </div>
          <button className="btn ghost icon" onClick={() => downloadBlob(a)} aria-label="Scarica">
            <Download size={15} />
          </button>
          <button
            className="btn ghost icon"
            aria-label="Elimina allegato"
            onClick={() => removeWithUndo(() => repo.removeAttachment(a.id), `«${a.name}» eliminato`)}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <input ref={input} type="file" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      <button className="btn" style={{ marginTop: items.length ? 10 : 0 }} onClick={() => input.current?.click()}>
        <Paperclip size={15} /> Aggiungi file
      </button>
    </section>
  );
}

// ───────────── Struttura ─────────────

export function StructureSection({ node, cur }: { node: SkillNode; cur: Curriculum }) {
  const { act, confirm, removeWithUndo } = useFeedback();
  const siblings = cur.kids.get(node.parentId) ?? [];
  const idx = siblings.findIndex((s) => s.id === node.id);
  const targets = useMemo(() => {
    const banned = new Set([node.id, ...descendantIds(node.id, cur.nodes)]);
    const root = { id: '__root__', title: '— Livello radice (diventa disciplina)' } as SkillNode;
    return [...(node.parentId ? [root] : []), ...cur.nodes.filter((n) => !banned.has(n.id) && n.id !== node.parentId)];
  }, [cur.nodes, node.id, node.parentId]);

  const remove = async () => {
    const s = await repo.subtreeStats(node.id);
    const parts = [
      s.nodes > 1 && `${s.nodes - 1} nodi figli`,
      s.objectives && `${s.objectives} obiettivi`,
      s.assessments && `${s.assessments} verifiche`,
      s.attachments && `${s.attachments} allegati`,
      s.edges && `${s.edges} collegamenti`,
    ].filter(Boolean);
    const ok = await confirm({
      title: `Eliminare «${node.title}»?`,
      body: parts.length
        ? `Verranno eliminati anche: ${parts.join(', ')}.\nPotrai annullare subito; in più viene creato uno snapshot ripristinabile dalla pagina Backup.`
        : 'Il nodo è vuoto.',
      confirm: 'Elimina',
      danger: true,
    });
    if (!ok) return;
    const parent = node.parentId;
    if (await removeWithUndo(() => repo.deleteNode(node.id), `«${node.title}» eliminato`)) go('curriculum', parent);
  };

  return (
    <section className="card">
      <div className="card-head">
        <GitBranch size={16} color="var(--ink-3)" />
        <h3 className="grow">Struttura</h3>
      </div>
      <div className="row">
        <button className="btn sm" disabled={idx <= 0} onClick={() => act(() => repo.reorderNode(node.id, -1))}>
          <ArrowUp size={14} /> Su
        </button>
        <button className="btn sm" disabled={idx < 0 || idx >= siblings.length - 1} onClick={() => act(() => repo.reorderNode(node.id, 1))}>
          <ArrowDown size={14} /> Giù
        </button>
        <div style={{ flex: 1, minWidth: 220 }}>
          <Picker
            items={targets}
            label={(n) => n.title}
            sub={(n) => (n.id === '__root__' ? '' : cur.pathLabel(n))}
            placeholder="Sposta sotto…"
            onPick={(n) => act(() => repo.moveNode(node.id, n.id === '__root__' ? null : n.id), 'Spostato')}
          />
        </div>
        <button className="btn danger sm" onClick={remove}>
          <Trash2 size={14} /> Elimina
        </button>
      </div>
    </section>
  );
}
