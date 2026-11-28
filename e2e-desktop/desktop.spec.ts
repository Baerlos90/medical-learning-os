import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
// MLOS_EXE: percorso di un'app già impacchettata (es. release/linux-unpacked/medical-learning-os)
const launch = (dataDir: string): Promise<ElectronApplication> =>
  electron.launch({
    ...(process.env.MLOS_EXE ? { executablePath: process.env.MLOS_EXE, args: ['--no-sandbox'] } : { args: [ROOT, '--no-sandbox'] }),
    env: { ...process.env, MLOS_DATA_DIR: dataDir },
  });

/** Chiude dalla finestra (come l'utente): passa dal backup finale prima della chiusura. */
async function closeLikeUser(app: ElectronApplication) {
  const exited = new Promise<void>((r) => app.process().once('exit', () => r()));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await exited;
}

test('avvio, sicurezza e persistenza tra riavvii', async () => {
  const data = mkdtempSync(join(tmpdir(), 'mlos-data-'));
  let app = await launch(data);
  let win = await app.firstWindow();
  await expect(win.getByText('Il tuo percorso 2026–2031')).toBeVisible();
  expect(await win.evaluate(() => !!window.mlosDesktop?.isDesktop)).toBe(true);
  expect(await win.evaluate(() => 'serviceWorker' in navigator && navigator.serviceWorker.controller)).toBeFalsy();
  expect(await win.evaluate(() => fetch('app://medlearn/index.html').then((r) => r.headers.get('content-security-policy')))).toContain("default-src 'self'");
  await expect(win.evaluate(() => window.mlosDesktop!.backupWrite('../fuori.json', 'x'))).rejects.toThrow();

  await win.goto('app://medlearn/index.html#/curriculum/seed%3AA');
  await win.getByPlaceholder(/Nuovo obiettivo/).fill('Obiettivo desktop');
  await win.getByPlaceholder(/Nuovo obiettivo/).press('Enter');
  await expect(win.getByLabel('Obiettivo', { exact: true }).first()).toHaveValue('Obiettivo desktop');
  await closeLikeUser(app);
  expect(existsSync(join(data, 'IndexedDB'))).toBe(true);
  expect(JSON.parse(readFileSync(join(data, 'desktop-config.json'), 'utf8')).window.width).toBeGreaterThan(0);

  app = await launch(data);
  win = await app.firstWindow();
  await win.goto('app://medlearn/index.html#/curriculum/seed%3AA');
  await expect(win.getByLabel('Obiettivo', { exact: true }).first()).toHaveValue('Obiettivo desktop');
  await app.close();
});

test('link esterni aperti nel browser di sistema, nessuna navigazione fuori', async () => {
  const app = await launch(mkdtempSync(join(tmpdir(), 'mlos-data-')));
  const win = await app.firstWindow();
  await expect(win.getByText('Il tuo percorso 2026–2031')).toBeVisible();
  await app.evaluate(({ shell }) => {
    (globalThis as { opened?: string[] }).opened = [];
    shell.openExternal = async (u: string) => void (globalThis as { opened?: string[] }).opened!.push(u);
  });
  await win.evaluate(() => window.open('https://www.escardio.org/Guidelines', '_blank'));
  await win.evaluate(() => (location.href = 'https://example.org/'));
  await win.waitForTimeout(500);
  expect(win.url()).toMatch(/^app:\/\/medlearn\//);
  expect(await app.evaluate(() => (globalThis as { opened?: string[] }).opened)).toEqual(['https://www.escardio.org/Guidelines', 'https://example.org/']);
  expect(app.windows()).toHaveLength(1);
  await app.close();
});

test('backup automatico su cartella, anche alla chiusura', async () => {
  const data = mkdtempSync(join(tmpdir(), 'mlos-data-'));
  const folder = mkdtempSync(join(tmpdir(), 'mlos-backup-'));
  mkdirSync(data, { recursive: true });
  writeFileSync(join(data, 'desktop-config.json'), JSON.stringify({ backupDir: folder }));
  const app = await launch(data);
  const win = await app.firstWindow();
  await win.goto('app://medlearn/index.html#/backup');
  await expect(win.getByText(folder)).toBeVisible();
  await win.getByRole('button', { name: 'Esegui ora' }).click();
  await expect.poll(() => readdirSync(folder).filter((f) => f.endsWith('.json')).length).toBe(1);

  await win.goto('app://medlearn/index.html#/curriculum/seed%3AE');
  await win.getByPlaceholder(/Nuovo obiettivo/).fill('Scritto alla chiusura');
  await win.getByPlaceholder(/Nuovo obiettivo/).press('Enter');
  await expect(win.getByLabel('Obiettivo', { exact: true }).first()).toHaveValue('Scritto alla chiusura');
  await closeLikeUser(app);
  const [file] = readdirSync(folder).filter((f) => f.endsWith('.json'));
  expect(file).toMatch(/^medical-learning-os_auto_\d{4}-\d{2}-\d{2}\.json$/);
  expect(readFileSync(join(folder, file), 'utf8')).toContain('Scritto alla chiusura');
  expect(readdirSync(folder).some((f) => f.endsWith('.tmp'))).toBe(false);
});
