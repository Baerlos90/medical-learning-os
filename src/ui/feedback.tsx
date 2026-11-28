import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { DataError, bundleSize, undoDelete, type DeletedBundle } from '../core/db/repo';

/* Toast (con azione "Annulla") + conferma modale (niente window.confirm: funziona anche in PWA iOS). */

type ToastAction = { label: string; run: () => void };
type Toast = { id: number; text: string; kind: 'ok' | 'err' | 'info'; action?: ToastAction };
type ConfirmReq = { title: string; body: string; confirm: string; danger: boolean; resolve: (v: boolean) => void };

interface Ctx {
  toast: (text: string, kind?: Toast['kind'], action?: ToastAction) => void;
  confirm: (o: { title: string; body: string; confirm?: string; danger?: boolean }) => Promise<boolean>;
  /** Esegue un'azione mostrando gli errori di validazione come toast. */
  act: <T>(fn: () => Promise<T>, okText?: string) => Promise<T | undefined>;
  /** Esegue un'eliminazione e offre "Annulla" per qualche secondo. */
  removeWithUndo: (fn: () => Promise<DeletedBundle>, text: string) => Promise<DeletedBundle | undefined>;
}

const FeedbackCtx = createContext<Ctx | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [req, setReq] = useState<ConfirmReq | null>(null);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const toast = useCallback<Ctx['toast']>(
    (text, kind = 'info', action) => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-3), { id, text, kind, action }]);
      setTimeout(() => dismiss(id), action ? 9000 : kind === 'err' ? 6000 : 3000);
    },
    [dismiss],
  );

  const confirm = useCallback<Ctx['confirm']>(
    (o) =>
      new Promise((resolve) =>
        setReq({ title: o.title, body: o.body, confirm: o.confirm ?? 'Conferma', danger: o.danger ?? false, resolve }),
      ),
    [],
  );

  const act = useCallback<Ctx['act']>(
    async (fn, okText) => {
      try {
        const r = await fn();
        if (okText) toast(okText, 'ok');
        return r;
      } catch (e) {
        console.error(e);
        toast(e instanceof DataError ? e.message : `Errore: ${(e as Error).message}`, 'err');
        return undefined;
      }
    },
    [toast],
  );

  const removeWithUndo = useCallback<Ctx['removeWithUndo']>(
    async (fn, text) => {
      const bundle = await act(fn);
      if (bundle && bundleSize(bundle) > 0)
        toast(text, 'ok', { label: 'Annulla', run: () => void act(() => undoDelete(bundle), 'Ripristinato') });
      return bundle;
    },
    [act, toast],
  );

  const close = (v: boolean) => {
    req?.resolve(v);
    setReq(null);
  };

  return (
    <FeedbackCtx.Provider value={{ toast, confirm, act, removeWithUndo }}>
      {children}
      {req && (
        <div className="modal-back" onClick={() => close(false)}>
          <div className="card modal" role="dialog" aria-modal="true" aria-label={req.title} onClick={(e) => e.stopPropagation()}>
            <h2>{req.title}</h2>
            <p className="muted">{req.body}</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn ghost" onClick={() => close(false)} autoFocus>
                Annulla
              </button>
              <button className={`btn ${req.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>
                {req.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            <span>{t.text}</span>
            {t.action && (
              <button
                className="btn sm"
                onClick={() => {
                  t.action!.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </FeedbackCtx.Provider>
  );
}

export function useFeedback(): Ctx {
  const c = useContext(FeedbackCtx);
  if (!c) throw new Error('FeedbackProvider mancante');
  return c;
}
