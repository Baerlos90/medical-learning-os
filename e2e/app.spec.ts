import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const openNode = (page: Page, id: string) => page.goto(`#/curriculum/${encodeURIComponent(id)}`);

test('curriculum iniziale caricato e nessun overflow orizzontale', async ({ page }) => {
  await page.goto('#/curriculum');
  await expect(page.getByText('POCUS ed ecografia clinica', { exact: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('le modifiche persistono dopo il ricaricamento', async ({ page }) => {
  await openNode(page, 'seed:A');
  const obj = page.getByPlaceholder(/Nuovo obiettivo/);
  await obj.fill('Leggere un ECG in modo sistematico');
  await obj.press('Enter');
  await expect(page.getByLabel('Obiettivo', { exact: true }).first()).toHaveValue('Leggere un ECG in modo sistematico');
  await page.reload();
  await expect(page.getByLabel('Obiettivo', { exact: true }).first()).toHaveValue('Leggere un ECG in modo sistematico');
});

test('elimina con conferma, poi Annulla ripristina', async ({ page }) => {
  await openNode(page, 'seed:D');
  await page.getByRole('button', { name: 'Elimina', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina' }).click();
  await expect(page.locator('.tree-row', { hasText: 'IA applicata alla medicina' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(page.locator('.tree-row', { hasText: 'IA applicata alla medicina' })).toHaveCount(1);
});

test('immagine allegata a una verifica', async ({ page }) => {
  await openNode(page, 'seed:C.tecniche');
  await page.getByRole('button', { name: /Nuova verifica/ }).click();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.locator('.assess input[type=file]').setInputFiles({ name: 'lesione.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.img-tile img')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.img-tile img')).toHaveCount(1);
});

test('export JSON → import in un profilo pulito', async ({ page, browser }) => {
  await openNode(page, 'seed:E');
  await page.getByPlaceholder(/Nuovo obiettivo/).fill('Obiettivo da esportare');
  await page.getByPlaceholder(/Nuovo obiettivo/).press('Enter');
  await expect(page.getByLabel('Obiettivo', { exact: true }).first()).toHaveValue('Obiettivo da esportare');
  await page.goto('#/backup');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Backup completo/ }).click();
  const file = await (await dl).path();
  const json = JSON.parse(await readFile(file, 'utf8'));
  expect(json.format).toBe('medical-learning-os');
  expect(json.data.objectives.some((o: { text: string }) => o.text === 'Obiettivo da esportare')).toBe(true);

  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto('#/backup');
  await p2.locator('input[type=file][accept*=json]').setInputFiles(file);
  await p2.getByRole('button', { name: 'Sostituisci tutto' }).click();
  await p2.getByRole('button', { name: 'Importa', exact: true }).click();
  await p2.getByRole('dialog').getByRole('button', { name: 'Importa' }).click();
  await expect(p2.getByText('Import completato')).toBeVisible();
  await openNode(p2, 'seed:E');
  await expect(p2.getByLabel('Obiettivo', { exact: true }).first()).toHaveValue('Obiettivo da esportare');
  await ctx2.close();
});

test('funziona offline dopo la prima apertura', async ({ page, context }) => {
  await page.goto('#/');
  await expect(page.getByText('Il tuo percorso 2026–2031')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // la pagina ora è controllata dal service worker
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Il tuo percorso 2026–2031')).toBeVisible();
});

test('markdown nelle note: anteprima sicura', async ({ page }) => {
  await openNode(page, 'seed:B.fast');
  const area = page.getByLabel('Descrizione e note');
  await area.fill('**Finestre**: 4\n- RUQ\n- LUQ');
  await page.locator('h1').click();
  await page.getByRole('button', { name: 'Anteprima' }).first().click();
  await expect(page.locator('.md strong')).toHaveText('Finestre');
  await expect(page.locator('.md li')).toHaveCount(2);
});

test('percorso: focus e obiettivo raggiunto restano dopo il ricaricamento', async ({ page }) => {
  await page.goto('#/');
  await expect(page.getByRole('button', { name: /Terapia del dolore e cure palliative/ })).toBeVisible();
  await page.getByRole('button', { name: /Terapia del dolore e cure palliative/ }).click();
  await page.getByRole('button', { name: /^Oppioidi: titolazione/ }).click();
  await page.getByRole('button', { name: /^Metti Oppioidi: titolazione.* in focus$/ }).click();
  await page.getByLabel('Impostare e titolare una terapia con oppioidi').check();
  await page.getByRole('link', { name: 'Percorso' }).first().click();
  await expect(page.getByText('1 di 36 obiettivi raggiunti')).toBeVisible();
  await expect(page.locator('.focus-item')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.focus-item', { hasText: 'Oppioidi' })).toBeVisible();
  await expect(page.getByText('1 di 36 obiettivi raggiunti')).toBeVisible();
});
