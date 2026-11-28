import { BookMarked, Compass, Moon, ShieldCheck, Sun, Waypoints } from 'lucide-react';
import { FeedbackProvider } from '../ui/feedback';
import { CurriculumPage } from '../modules/curriculum/CurriculumPage';
import { HomePage } from '../modules/percorso/HomePage';
import { AreaPage } from '../modules/percorso/AreaPage';
import { lazy, Suspense } from 'react';
import { href, useRoute, type Route } from './route';
import { useTheme } from './theme';
import { Banners, useAutoBackupRunner } from './banners';
import { isDesktop } from '../core/desktop';
import { APP_VERSION } from '../core/backup/backup';

// Pagine secondarie caricate a richiesta (tutte comunque in cache offline)
const SourcesPage = lazy(() => import('../modules/sources/SourcesPage').then((m) => ({ default: m.SourcesPage })));
const BackupPage = lazy(() => import('../modules/backup/BackupPage').then((m) => ({ default: m.BackupPage })));

const NAV: { page: Route['page']; label: string; Icon: typeof Waypoints; also?: Route['page'][] }[] = [
  { page: 'home', label: 'Percorso', Icon: Compass, also: ['area'] },
  { page: 'curriculum', label: 'Struttura', Icon: Waypoints },
  { page: 'sources', label: 'Fonti', Icon: BookMarked },
  { page: 'backup', label: 'Backup', Icon: ShieldCheck },
];

export function App() {
  const route = useRoute();
  const [theme, toggleTheme] = useTheme();
  useAutoBackupRunner();

  return (
    <FeedbackProvider>
      <div className="app">
        <aside className="sidebar">
          <div className="brand">
            <img src="icons/favicon.svg" alt="" />
            <div>
              <b>Medical Learning OS</b>
              <small>Formazione MMG</small>
            </div>
          </div>
          {NAV.map(({ page, label, Icon, also }) => (
            <a key={page} href={href(page)} className={`nav-item ${route.page === page || also?.includes(route.page) ? 'active' : ''}`}>
              <Icon size={18} />
              {label}
            </a>
          ))}
          <div className="sidebar-foot">
            <button className="btn ghost" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              {theme === 'dark' ? 'Tema chiaro' : 'Tema scuro'}
            </button>
            <span className="faint">v{APP_VERSION} · {isDesktop() ? 'desktop' : 'offline'}</span>
          </div>
        </aside>
        <main className="main">
          <Banners route={route} />
          {route.page === 'home' && <HomePage />}
          {route.page === 'area' && <AreaPage id={route.id} />}
          {route.page === 'curriculum' && <CurriculumPage selectedId={route.id} />}
          <Suspense fallback={<div className="page faint">Caricamento…</div>}>
            {route.page === 'sources' && <SourcesPage selectedId={route.id} />}
            {route.page === 'backup' && <BackupPage theme={theme} toggleTheme={toggleTheme} />}
          </Suspense>
        </main>
      </div>
    </FeedbackProvider>
  );
}
