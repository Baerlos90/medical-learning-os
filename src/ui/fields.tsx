import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Bozza locale + salvataggio con debounce e su blur. Non sovrascrive mentre l'utente scrive. */
function useDraft(value: string, onCommit: (v: string) => void, required: boolean, delay = 600) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);

  const commit = (v: string, final: boolean) => {
    if (v === latest.current) return;
    if (required && !v.trim()) {
      if (final) setDraft(latest.current);
      return;
    }
    onCommit(v);
  };

  useEffect(() => {
    if (!focused.current) return;
    const t = setTimeout(() => commit(draft, false), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  return {
    value: draft,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onFocus: () => (focused.current = true),
    onBlur: () => {
      focused.current = false;
      commit(draft, true);
    },
  };
}

interface TextProps {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
  type?: string;
  ariaLabel?: string;
}

export function TextInput({ value, onCommit, placeholder, className = 'input', required = false, type = 'text', ariaLabel }: TextProps) {
  const d = useDraft(value, onCommit, required);
  return <input {...d} type={type} className={className} placeholder={placeholder} aria-label={ariaLabel ?? placeholder} />;
}

export function TextArea({ value, onCommit, placeholder, rows = 3, ariaLabel }: TextProps & { rows?: number }) {
  const d = useDraft(value, onCommit, false);
  return <textarea {...d} className="textarea" rows={rows} placeholder={placeholder} aria-label={ariaLabel ?? placeholder} />;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: 'block' }}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="radiogroup">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`toggle btn ghost ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <span className="track" />
      {label}
    </button>
  );
}

export function TagsField({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    const parts = text.split(',').map((t) => t.trim()).filter(Boolean);
    if (parts.length) onChange([...tags, ...parts]);
    setText('');
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add();
    } else if (e.key === 'Backspace' && !text && tags.length) onChange(tags.slice(0, -1));
  };
  return (
    <div className="row" style={{ gap: 6 }}>
      {tags.map((t) => (
        <span key={t} className="chip">
          #{t}
          <button aria-label={`Rimuovi ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>
            <X size={12} />
          </button>
        </span>
      ))}
      <input className="input" style={{ width: 140, padding: '4px 8px' }} value={text} placeholder="+ tag" onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onBlur={add} />
    </div>
  );
}

/** Ricerca con menu a tendina (nodi o fonti). `onCreate` aggiunge l'opzione "crea". */
export function Picker<T extends { id: string }>({
  items,
  label,
  sub,
  onPick,
  placeholder,
  onCreate,
  createLabel,
}: {
  items: T[];
  label: (i: T) => string;
  sub?: (i: T) => string;
  onPick: (i: T) => void;
  placeholder: string;
  onCreate?: (q: string) => void;
  createLabel?: (q: string) => string;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hl, setHl] = useState(0);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? items.filter((i) => `${label(i)} ${sub?.(i) ?? ''}`.toLowerCase().includes(s)) : items;
    return list.slice(0, 30);
  }, [q, items, label, sub]);
  const showCreate = !!onCreate && q.trim().length > 1;
  const total = results.length + (showCreate ? 1 : 0);

  const choose = (idx: number) => {
    if (idx < results.length) onPick(results[idx]);
    else if (showCreate) onCreate!(q.trim());
    setQ('');
    setOpen(false);
  };

  return (
    <div className="picker">
      <input
        className="input"
        value={q}
        placeholder={placeholder}
        aria-label={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQ(e.target.value);
          setHl(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setHl((h) => Math.min(h + 1, total - 1));
          else if (e.key === 'ArrowUp') setHl((h) => Math.max(h - 1, 0));
          else if (e.key === 'Enter' && total) {
            e.preventDefault();
            choose(hl);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && total > 0 && (
        <div className="picker-menu">
          {results.map((i, k) => (
            <button key={i.id} className={`picker-opt ${k === hl ? 'hl' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(k)}>
              {label(i)}
              {sub && <small>{sub(i)}</small>}
            </button>
          ))}
          {showCreate && (
            <button className={`picker-opt ${hl === results.length ? 'hl' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(results.length)}>
              {createLabel ? createLabel(q.trim()) : `+ Crea «${q.trim()}»`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
