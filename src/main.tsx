import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/600.css';
import './styles/global.css';
import { App } from './app/App';
import { db } from './core/db/schema';
import { ensureSeeded, upgradeSeed } from './core/seed/seed';
import { maybeDailySnapshot } from './core/backup/snapshots';
import { requestPersistence } from './core/storage/persist';

async function boot() {
  const root = createRoot(document.getElementById('root')!);
  // Un'altra scheda ha aperto una versione più recente del database: ricarica per allinearsi.
  db.on('versionchange', () => {
    db.close();
    window.location.reload();
    return false;
  });
  try {
    await db.open();
    await ensureSeeded();
    await upgradeSeed();
    await maybeDailySnapshot();
    void requestPersistence();
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (e) {
    console.error(e);
    root.render(
      <div className="page">
        <h1>Impossibile aprire l'archivio locale</h1>
        <p className="muted">
          IndexedDB non è disponibile (navigazione privata o spazio esaurito?). Dettaglio: {(e as Error).message}
        </p>
      </div>,
    );
  }
}

void boot();
