import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FolderSync, ShieldCheck, Smartphone, X } from 'lucide-react';
import { db } from '../core/db/schema';
import { daysSince } from '../core/util/id';
import { getAutoBackupState, resumeAutoBackupPermission, runAutoBackup } from '../core/backup/autoBackup';
import { href, type Route } from './route';
import { getDesktop } from '../core/desktop';
import { loadPref, savePref } from './theme';

export const BACKUP_REMINDER_DAYS = 7;

/** Esegue il backup automatico su cartella (se configurato): all'avvio, ogni 10 min, e quando l'app va in background. */
export function useAutoBackupRunner() {
  useEffect(() => {
    void runAutoBackup();
    // Versione desktop: backup finale prima che la finestra si chiuda
    getDesktop()?.onBeforeClose(() => runAutoBackup({ ignoreThrottle: true }));
    const t = setInterval(() => void runAutoBackup(), 10 * 60 * 1000);
    const onHide = () => document.visibilityState === 'hidden' && void runAutoBackup({ ignoreThrottle: true });
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);
}

function isIosBrowserTab(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = (navigator as { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !standalone;
}

export function Banners({ route }: { route: Route }) {
  // undefined = in caricamento, null = mai
  const local = useLiveQuery(async () => {
    const rows = await db.local.bulkGet(['lastExportAt', 'autoBackupLastAt', 'autoBackupDir']);
    const dates = [rows[0]?.value, rows[1]?.value].filter((x): x is string => typeof x === 'string').sort();
    return { last: dates.pop() ?? null, hasAuto: !!rows[2] }; // desktop: nessun permesso da riconfermare
  }, []);
  const [autoPaused, setAutoPaused] = useState(false);
  const [iosDismissed, setIosDismissed] = useState(() => loadPref('iosBannerDismissed', false));

  useEffect(() => {
    if (!local?.hasAuto) return setAutoPaused(false);
    void getAutoBackupState().then((s) => setAutoPaused(s.permission === 'prompt'));
  }, [local?.hasAuto, local?.last]);

  if (local === undefined) return null;
  const days = daysSince(local.last);
  const showReminder = route.page !== 'backup' && (days === null || days >= BACKUP_REMINDER_DAYS);
  const showIos = !iosDismissed && isIosBrowserTab();

  return (
    <>
      {showIos && (
        <div className="banner info" role="status">
          <Smartphone size={16} />
          <span className="grow">
            Su iPhone/iPad aggiungi l’app alla schermata Home (Condividi → «Aggiungi alla schermata Home»): nelle schede di Safari i dati possono essere
            cancellati dopo 7 giorni senza utilizzo.
          </span>
          <button className="btn ghost icon" aria-label="Chiudi" onClick={() => (savePref('iosBannerDismissed', true), setIosDismissed(true))}>
            <X size={14} />
          </button>
        </div>
      )}
      {autoPaused && (
        <div className="banner" role="status">
          <FolderSync size={16} />
          <span className="grow">Backup automatico in pausa: il browser chiede di riconfermare l’accesso alla cartella.</span>
          <button
            className="btn sm"
            onClick={async () => {
              if (await resumeAutoBackupPermission()) {
                setAutoPaused(false);
                void runAutoBackup({ ignoreThrottle: true });
              }
            }}
          >
            Riattiva
          </button>
        </div>
      )}
      {showReminder && (
        <div className="banner" role="status">
          <ShieldCheck size={16} />
          <span className="grow">
            {days === null ? 'Non hai ancora fatto un backup su file.' : `Ultimo backup su file ${days} giorni fa.`} I dati vivono solo in questo
            browser.
          </span>
          <a className="btn sm" href={href('backup')}>
            Esporta ora
          </a>
        </div>
      )}
    </>
  );
}
