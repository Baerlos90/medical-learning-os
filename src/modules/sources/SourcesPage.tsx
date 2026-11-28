import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, BadgeCheck, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { db } from '../../core/db/schema';
import * as repo from '../../core/db/repo';
import type { EpistemicStatus, Source } from '../../core/db/types';
import { EPISTEMIC_LABEL } from '../../core/db/types';
import { formatDate, nowIso } from '../../core/util/id';
import { Field, Segmented, TextInput } from '../../ui/fields';
import { MarkdownField } from '../../ui/Markdown';
import { useFeedback } from '../../ui/feedback';
import { go } from '../../app/route';

const EPI_OPTS = (Object.keys(EPISTEMIC_LABEL) as EpistemicStatus[]).map((v) => ({ value: v, label: EPISTEMIC_LABEL[v] }));

/** Evidence Library — versione base (M1). Versionamento avanzato in Milestone 5. */
export function SourcesPage({ selectedId }: { selectedId: string | null }) {
  const { act } = useFeedback();
  const sources = useLiveQuery(() => db.sources.toArray(), []);
  const nodes = useLiveQuery(() => db.nodes.toArray(), []) ?? [];
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (sources ?? [])
      .filter((x) => !s || `${x.title} ${x.publisher} ${x.year ?? ''}`.toLowerCase().includes(s))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [sources, q]);
  const selected = sources?.find((s) => s.id === selectedId);

  const add = async () => {
    const s = await act(() => repo.createSource({ title: 'Nuova fonte' }));
    if (s) go('sources', s.id);
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Fonti</h1>
        <span className="grow" />
        <span className="faint">Ente, anno, versione, pagina, data di verifica e stato epistemico</span>
      </div>
      <div className={`split ${selected ? 'has-sel' : ''}`}>
        <div className="card tree-panel">
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={15} style={{ position: 'absolute', left: 9, top: 10, color: 'var(--ink-3)' }} />
              <input className="input" style={{ paddingLeft: 30 }} placeholder="Cerca fonte, ente, anno" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button className="btn primary icon" onClick={add} aria-label="Nuova fonte">
              <Plus size={18} />
            </button>
          </div>
          <div className="tree-scroll">
            {list.map((s) => (
              <div key={s.id} className={`tree-row ${s.id === selectedId ? 'sel' : ''}`} onClick={() => go('sources', s.id)}>
                <span className="t">
                  {s.title}
                  <div className="faint">{[s.publisher, s.year].filter(Boolean).join(' · ') || '—'}</div>
                </span>
                <span className={`chip ${s.epistemicStatus === 'verified' ? '' : 'amber'}`}>{EPISTEMIC_LABEL[s.epistemicStatus]}</span>
              </div>
            ))}
            {sources && !list.length && <div className="empty">Nessuna fonte</div>}
          </div>
        </div>
        <div className="editor-col">
          {selected ? (
            <SourceEditor key={selected.id} s={selected} linkedNodes={nodes.filter((n) => n.sourceIds.includes(selected.id))} />
          ) : (
            <div className="card empty">Seleziona o crea una fonte. Nessuna fonte viene generata automaticamente.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function SourceEditor({ s, linkedNodes }: { s: Source; linkedNodes: { id: string; title: string }[] }) {
  const { act, confirm, removeWithUndo } = useFeedback();
  const save = (patch: Partial<Source>) => act(() => repo.updateSource(s.id, patch));
  const remove = async () => {
    const ok = await confirm({
      title: `Eliminare «${s.title}»?`,
      body: linkedNodes.length ? `La fonte verrà scollegata da ${linkedNodes.length} nodi.` : 'La fonte non è collegata a nessun nodo.',
      confirm: 'Elimina',
      danger: true,
    });
    if (!ok) return;
    await removeWithUndo(() => repo.deleteSource(s.id), `Fonte «${s.title}» eliminata`);
    if (!(await db.sources.get(s.id))) go('sources');
  };
  return (
    <div className="card">
      <div className="crumbs">
        <button className="btn ghost sm mobile-only" onClick={() => go('sources')} aria-label="Torna all'elenco">
          <ArrowLeft size={14} />
        </button>
        <span className={`chip ${s.epistemicStatus === 'verified' ? 'gold' : 'amber'}`}>{EPISTEMIC_LABEL[s.epistemicStatus]}</span>
      </div>
      <TextInput className="input title-input" value={s.title} required ariaLabel="Titolo" onCommit={(title) => save({ title })} />
      <div className="grid2" style={{ marginTop: 12 }}>
        <Field label="Ente / società scientifica / editore">
          <TextInput value={s.publisher} placeholder="es. ESC, EULAR, AIFA, AAFP" onCommit={(publisher) => save({ publisher })} />
        </Field>
        <Field label="Anno">
          <TextInput
            value={s.year?.toString() ?? ''}
            type="number"
            placeholder="2025"
            onCommit={(v) => save({ year: v.trim() && Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : null })}
          />
        </Field>
        <Field label="Versione / aggiornamento">
          <TextInput value={s.version} placeholder="es. 2024 update" onCommit={(version) => save({ version })} />
        </Field>
        <Field label="Pagina / sezione">
          <TextInput value={s.page} placeholder="es. p. 12, tab. 3" onCommit={(page) => save({ page })} />
        </Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <Field label="URL / DOI">
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <TextInput value={s.url} placeholder="https://…" onCommit={(url) => save({ url: url.trim() })} />
            {s.url && (
              <a className="btn icon" href={s.url} target="_blank" rel="noreferrer noopener" aria-label="Apri">
                <ExternalLink size={16} />
              </a>
            )}
          </div>
        </Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <span className="label">Stato epistemico</span>
        <div className="row">
          <Segmented value={s.epistemicStatus} options={EPI_OPTS} onChange={(epistemicStatus) => save({ epistemicStatus })} />
          <button className="btn sm" onClick={() => save({ verifiedAt: nowIso(), epistemicStatus: 'verified' })}>
            <BadgeCheck size={14} /> Verificata oggi
          </button>
        </div>
        <div className="faint" style={{ marginTop: 6 }}>Ultima verifica: {formatDate(s.verifiedAt)}</div>
      </div>
      <div style={{ marginTop: 12 }}>
        <MarkdownField label="Note" value={s.notes} rows={4} placeholder="Raccomandazioni chiave, limiti, cosa controllare al prossimo aggiornamento…" onCommit={(notes) => save({ notes })} />
      </div>
      <div style={{ marginTop: 14 }}>
        <span className="label">Collegata a</span>
        <div className="row" style={{ gap: 6 }}>
          {linkedNodes.map((n) => (
            <button key={n.id} className="chip" style={{ cursor: 'pointer' }} onClick={() => go('curriculum', n.id)}>
              {n.title}
            </button>
          ))}
          {!linkedNodes.length && <span className="faint">Nessun nodo — collegala dall'editor del curriculum.</span>}
        </div>
      </div>
      <div className="row" style={{ marginTop: 16, justifyContent: 'space-between' }}>
        <span className="faint">Modificata {formatDate(s.updatedAt)}</span>
        <button className="btn danger sm" onClick={remove}>
          <Trash2 size={14} /> Elimina fonte
        </button>
      </div>
    </div>
  );
}
