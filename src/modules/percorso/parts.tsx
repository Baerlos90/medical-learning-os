import { useEffect, useState, type CSSProperties } from 'react';
import { db } from '../../core/db/schema';
import { ExternalLink, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import * as repo from '../../core/db/repo';
import type { Activity, ActivityKind, ActivityStatus, Objective, SkillNode } from '../../core/db/types';
import { ACTIVITY_KIND_LABEL, ACTIVITY_STATUS_LABEL } from '../../core/db/types';
import { useFeedback } from '../../ui/feedback';
import type { Progress } from './usePercorso';

export const pct = (p: Progress) => (p.total ? Math.round((p.done / p.total) * 100) : 0);

export function ProgressBar({ p, color, label = true }: { p: Progress; color?: string; label?: boolean }) {
  return (
    <div style={color ? ({ '--area': color } as CSSProperties) : undefined}>
      <div className="progress" role="progressbar" aria-valuenow={p.done} aria-valuemin={0} aria-valuemax={p.total} aria-label="Obiettivi raggiunti">
        <span style={{ width: `${pct(p)}%` }} />
      </div>
      {label && (
        <div className="progress-label">
          <span>
            {p.done} di {p.total} obiettivi raggiunti
          </span>
          <span>{pct(p)}%</span>
        </div>
      )}
    </div>
  );
}

const objectiveExists = async (id: string) => !!(await db.objectives.get(id));

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

export function ObjectiveCheck({ o }: { o: Objective }) {
  const { act } = useFeedback();
  // stato ottimistico: la spunta cambia subito, il database segue
  const [checked, setChecked] = useState(!!o.achievedAt);
  useEffect(() => setChecked(!!o.achievedAt), [o.achievedAt]);
  return (
    <label className={`obj ${checked ? 'done' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={async (e) => {
          const v = e.target.checked;
          setChecked(v);
          if ((await act(() => repo.setObjectiveAchieved(o.id, v))) === undefined && !(await objectiveExists(o.id))) setChecked(!v);
        }}
        aria-label={o.text}
      />
      <span className="txt">
        {o.text}
        {o.achievedAt && <small>Raggiunto il {shortDate(o.achievedAt)} · autovalutazione</small>}
      </span>
    </label>
  );
}

export function FocusStar({ node }: { node: SkillNode }) {
  const { act } = useFeedback();
  return (
    <button
      className={`star ${node.focus ? 'on' : ''}`}
      title={node.focus ? 'Togli dal focus' : 'Metti in focus: ci sto lavorando adesso'}
      aria-label={node.focus ? `Togli ${node.title} dal focus` : `Metti ${node.title} in focus`}
      aria-pressed={node.focus}
      onClick={(e) => {
        e.stopPropagation();
        act(() => repo.setFocus(node.id, !node.focus), node.focus ? undefined : 'In focus: la trovi nella pagina Percorso');
      }}
    >
      <Star size={18} fill={node.focus ? 'currentColor' : 'none'} />
    </button>
  );
}

// ───────────── Attività formative ─────────────

const KIND_OPTS = Object.entries(ACTIVITY_KIND_LABEL) as [ActivityKind, string][];
const STATUS_OPTS = Object.entries(ACTIVITY_STATUS_LABEL) as [ActivityStatus, string][];

function ActivityForm({
  initial,
  defaultArea,
  areas,
  onDone,
}: {
  initial?: Activity;
  defaultArea?: string;
  areas: SkillNode[];
  onDone: () => void;
}) {
  const { act } = useFeedback();
  const [f, setF] = useState({
    title: initial?.title ?? '',
    kind: initial?.kind ?? ('course' as ActivityKind),
    status: initial?.status ?? ('planned' as ActivityStatus),
    areaId: initial?.areaId ?? defaultArea ?? '',
    provider: initial?.provider ?? '',
    startDate: initial?.startDate ?? '',
    endDate: initial?.endDate ?? '',
    url: initial?.url ?? '',
    notes: initial?.notes ?? '',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    const data = { ...f, areaId: f.areaId || null, startDate: f.startDate || null, endDate: f.endDate || null };
    const ok = await act<unknown>(
      () => (initial ? repo.updateActivity(initial.id, data).then(() => true) : repo.createActivity(data)),
      initial ? 'Attività aggiornata' : 'Attività aggiunta',
    );
    if (initial ? true : ok !== undefined) onDone();
  };
  return (
    <div className="card stack" style={{ marginTop: 10 }}>
      <input className="input" placeholder="Titolo (es. Congresso SIMG 2027)" value={f.title} onChange={set('title')} aria-label="Titolo" autoFocus />
      <div className="form-grid">
        <label>
          <span className="label">Tipo</span>
          <select className="select" value={f.kind} onChange={set('kind')}>
            {KIND_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>
          <span className="label">Stato</span>
          <select className="select" value={f.status} onChange={set('status')}>
            {STATUS_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>
          <span className="label">Area</span>
          <select className="select" value={f.areaId} onChange={set('areaId')}>
            <option value="">—</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          </select>
        </label>
        <label>
          <span className="label">Ente / luogo</span>
          <input className="input" value={f.provider} onChange={set('provider')} />
        </label>
        <label>
          <span className="label">Dal</span>
          <input className="input" type="date" value={f.startDate} onChange={set('startDate')} />
        </label>
        <label>
          <span className="label">Al</span>
          <input className="input" type="date" value={f.endDate} onChange={set('endDate')} />
        </label>
      </div>
      <input className="input" placeholder="Link (programma, piattaforma…)" value={f.url} onChange={set('url')} aria-label="Link" />
      <textarea className="textarea" rows={2} placeholder="Note" value={f.notes} onChange={set('notes')} aria-label="Note" />
      <div className="row">
        <button className="btn primary" disabled={!f.title.trim()} onClick={save}>Salva</button>
        <button className="btn ghost" onClick={onDone}>Annulla</button>
      </div>
    </div>
  );
}

const when = (a: Activity) => {
  const d = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  if (a.startDate && a.endDate && a.endDate !== a.startDate) return `${d(a.startDate)} → ${d(a.endDate)}`;
  return a.startDate ? d(a.startDate) : '';
};

export function ActivityList({ items, areas, areaName, defaultArea }: { items: Activity[]; areas: SkillNode[]; areaName: (id: string) => string; defaultArea?: string }) {
  const { removeWithUndo } = useFeedback();
  const [editing, setEditing] = useState<string | null>(null);
  const sorted = [...items].sort((a, b) => ['ongoing', 'planned', 'done'].indexOf(a.status) - ['ongoing', 'planned', 'done'].indexOf(b.status) || (a.startDate ?? '9').localeCompare(b.startDate ?? '9'));
  return (
    <div>
      {sorted.map((a) =>
        editing === a.id ? (
          <ActivityForm key={a.id} initial={a} areas={areas} onDone={() => setEditing(null)} />
        ) : (
          <div key={a.id} className="activity">
            <div className="grow">
              <div className="row" style={{ gap: 8 }}>
                <span className="t">{a.title}</span>
                <span className={`chip st-${a.status}`}>{ACTIVITY_STATUS_LABEL[a.status]}</span>
              </div>
              <div className="meta">
                {[ACTIVITY_KIND_LABEL[a.kind], a.provider, when(a), a.areaId && areaName(a.areaId)].filter(Boolean).join(' · ')}
              </div>
              {a.notes && <div className="notes">{a.notes}</div>}
            </div>
            {a.url && (
              <a className="btn ghost icon" href={a.url} target="_blank" rel="noreferrer noopener" aria-label="Apri link">
                <ExternalLink size={15} />
              </a>
            )}
            <button className="btn ghost icon" aria-label={`Modifica ${a.title}`} onClick={() => setEditing(a.id)}>
              <Pencil size={15} />
            </button>
            <button className="btn ghost icon" aria-label={`Elimina ${a.title}`} onClick={() => removeWithUndo(() => repo.deleteActivity(a.id), 'Attività eliminata')}>
              <Trash2 size={15} />
            </button>
          </div>
        ),
      )}
      {editing === 'new' ? (
        <ActivityForm areas={areas} defaultArea={defaultArea} onDone={() => setEditing(null)} />
      ) : (
        <button className="btn" style={{ marginTop: items.length ? 10 : 0 }} onClick={() => setEditing('new')}>
          <Plus size={15} /> Aggiungi corso, congresso, libro…
        </button>
      )}
    </div>
  );
}
