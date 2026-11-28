import { useState, type CSSProperties } from 'react';
import { ArrowRight, Hourglass, X } from 'lucide-react';
import { usePercorso } from './usePercorso';
import { ActivityList, FocusStar, ObjectiveCheck, ProgressBar } from './parts';
import { areaLetter } from './usePercorso';
import { go, href } from '../../app/route';
import { loadPref, savePref } from '../../app/theme';
import { APP_VERSION } from '../../core/backup/backup';

export function HomePage() {
  const p = usePercorso();
  const [showGuide, setShowGuide] = useState(() => !loadPref('guideDismissed', false));
  const weightSum = p.areas.reduce((s, a) => s + (a.node.weight ?? 0), 0);
  const areaNodes = p.areas.map((a) => a.node);

  if (p.loading) return <div className="page faint">Caricamento…</div>;

  return (
    <div className="page">
      <div className="hero">
        <h1>Il tuo percorso 2026–2031</h1>
        <span className="grow" />
        <span className="faint">versione {APP_VERSION}</span>
      </div>
      <p className="lede">
        Cinque aree, con il peso che hai dato a ciascuna. Le barre contano gli obiettivi che hai segnato come raggiunti: è un'autovalutazione,
        non una certificazione.
      </p>

      {showGuide && (
        <section className="card onboard" style={{ marginBottom: 18 }}>
          <div className="card-head">
            <h2 className="grow" style={{ margin: 0 }}>Come si usa</h2>
            <button
              className="btn ghost icon"
              aria-label="Chiudi la guida"
              onClick={() => {
                savePref('guideDismissed', true);
                setShowGuide(false);
              }}
            >
              <X size={16} />
            </button>
          </div>
          <ol>
            <li>Apri un'area e tocca la stella ☆ accanto alle 1–3 competenze su cui lavori adesso: compariranno qui sotto.</li>
            <li>Quando ritieni di aver raggiunto un obiettivo, spuntalo. Puoi sempre togliere la spunta.</li>
            <li>Aggiungi corsi, congressi e libri in «Attività formative».</li>
            <li>Ogni tanto apri Backup ed esporta, oppure attiva il backup automatico su una cartella.</li>
          </ol>
        </section>
      )}

      <div className="area-grid">
        {p.areas.map((a) => (
          <button key={a.node.id} className="area-card" style={{ '--area': a.color } as CSSProperties} onClick={() => go('area', a.node.id)}>
            <div className="area-head">
              <span className="letter">{areaLetter(a.node.id, a.node.title)}</span>
              <h3>{a.node.title}</h3>
              <span className="weight">{a.node.weight}%</span>
            </div>
            <ProgressBar p={a.progress} />
            <div className="faint">
              {a.competences} competenze{a.focus.length ? ` · ${a.focus.length} in focus` : ''}
            </div>
            {a.next && (
              <div className="next">
                Prossimo: <b>{a.next.objective.text}</b>
                <div className="faint">{a.next.node.title}</div>
              </div>
            )}
          </button>
        ))}
      </div>
      {weightSum !== 100 && p.areas.length > 0 && (
        <p className="faint" style={{ marginTop: 8 }}>
          La somma dei pesi è {weightSum}%: puoi correggerla dentro ciascuna area.
        </p>
      )}

      <div className="section-title">
        <h2>In focus adesso</h2>
        <span className="grow" />
        <span className="faint">{p.focusAll.length} competenze</span>
      </div>
      {p.focusAll.length === 0 ? (
        <div className="empty">Nessuna competenza in focus. Apri un'area e tocca ☆ accanto a ciò su cui vuoi lavorare.</div>
      ) : (
        p.focusAll.map((n) => {
          const objs = p.objByNode.get(n.id) ?? [];
          const open = objs.filter((o) => !o.achievedAt);
          const area = p.areaOf(n.id);
          return (
            <div key={n.id} className="focus-item" style={{ '--area': p.colorOf(n.id) } as CSSProperties}>
              <div className="focus-head">
                <FocusStar node={n} />
                <span className="t">{n.title}</span>
                {n.timeCritical && <Hourglass size={14} color="var(--amber)" aria-label="Tempo-critica" />}
                <span className="faint">{area?.title}</span>
                <a className="btn ghost sm" href={href('area', area?.id)}>
                  Apri <ArrowRight size={13} />
                </a>
              </div>
              <div style={{ margin: '6px 0' }}>
                <ProgressBar p={p.progressOf(n.id)} color={p.colorOf(n.id)} />
              </div>
              {open.length === 0 ? (
                <p className="faint" style={{ margin: 0 }}>Tutti gli obiettivi segnati come raggiunti. Toglila dal focus o aggiungi obiettivi.</p>
              ) : (
                <div style={{ '--area': p.colorOf(n.id) } as CSSProperties}>
                  {open.slice(0, 3).map((o) => (
                    <ObjectiveCheck key={o.id} o={o} />
                  ))}
                  {open.length > 3 && <div className="faint" style={{ paddingLeft: 34 }}>e altri {open.length - 3}</div>}
                </div>
              )}
            </div>
          );
        })
      )}

      <div className="section-title">
        <h2>Attività formative</h2>
      </div>
      <ActivityList items={p.activities} areas={areaNodes} areaName={(id) => p.byId.get(id)?.title ?? ''} />

      {p.others.length > 0 && (
        <>
          <div className="section-title">
            <h2>Altre discipline</h2>
          </div>
          <p className="faint" style={{ marginTop: -6 }}>Fuori dalle cinque aree del percorso (ad esempio dal vecchio curriculum).</p>
          <div className="row">
            {p.others.map((o) => (
              <a key={o.node.id} className="chip" href={href('area', o.node.id)} style={{ textDecoration: 'none' }}>
                {o.node.title} · {o.progress.done}/{o.progress.total}
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
