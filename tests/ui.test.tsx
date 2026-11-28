// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../src/app/App';
import { db } from '../src/core/db/schema';
import { ensureSeeded } from '../src/core/seed/seed';
import { resetDb } from './helpers';

// senza globals di Vitest il cleanup automatico non c'è: smonta l'app tra un test e l'altro
afterEach(cleanup);

beforeEach(async () => {
  await resetDb();
  await ensureSeeded();
  window.location.hash = '';
});

describe('interfaccia', () => {
  it('la home mostra le cinque aree, la guida e le attività', async () => {
    render(<App />);
    for (const t of ['Terapia del dolore e cure palliative', 'POCUS ed ecografia clinica', 'Mesoterapia antalgica', 'IA applicata alla medicina', 'Medicina generale'])
      expect(await screen.findByText(t)).toBeTruthy();
    expect(screen.getByText('Come si usa')).toBeTruthy();
    expect(screen.getByText(/Master di I livello in Gestione delle cure palliative/)).toBeTruthy();
    expect(await screen.findByText(/Non hai ancora fatto un backup/)).toBeTruthy();
  });

  it('spuntare un obiettivo nella pagina area aggiorna i progressi', async () => {
    window.location.hash = '#/area/seed%3AB';
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^FAST/ }));
    await act(async () => fireEvent.click(screen.getByLabelText(/^Teoria: anatomia/, { selector: 'input' })));
    await waitFor(async () => expect((await db.objectives.filter((o) => !!o.achievedAt).count())).toBe(1));
    expect(await screen.findByText('1 di 27 obiettivi raggiunti')).toBeTruthy();
  });

  it('crea una nuova disciplina dalla Struttura', async () => {
    window.location.hash = '#/curriculum';
    render(<App />);
    expect(await screen.findByText('POCUS ed ecografia clinica')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByLabelText('Nuova disciplina')));
    await waitFor(async () => expect(await db.nodes.filter((n) => n.title === 'Nuova disciplina').count()).toBe(1));
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/curriculum\//));
  });

  it('apre la pagina backup con i conteggi reali', async () => {
    window.location.hash = '#/backup';
    render(<App />);
    expect(await screen.findByText('Backup e dati')).toBeTruthy();
    const n = await db.nodes.count();
    await waitFor(() => expect(screen.getAllByText(String(n)).length).toBeGreaterThan(0));
  });
});

describe('markdown sicuro', () => {
  it('rende la formattazione e rimuove script/handler', async () => {
    const { renderMarkdown } = await import('../src/ui/Markdown');
    const html = renderMarkdown('**forte** [ESC](https://www.escardio.org)\n<script>alert(1)</script><img src=x onerror="alert(2)">');
    expect(html).toContain('<strong>forte</strong>');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
  });
});

describe('annulla dalla UI', () => {
  it('eliminare un obiettivo mostra Annulla e lo ripristina', async () => {
    const { addObjective } = await import('../src/core/db/repo');
    await addObjective('seed:A', 'Obiettivo da annullare');
    window.location.hash = '#/curriculum/seed%3AA';
    render(<App />);
    await screen.findByDisplayValue('Obiettivo da annullare');
    await act(async () => fireEvent.click(screen.getByLabelText('Elimina obiettivo')));
    await waitFor(async () => expect(await db.objectives.where('nodeId').equals('seed:A').count()).toBe(0));
    await act(async () => fireEvent.click(await screen.findByText('Annulla')));
    await waitFor(async () => expect(await db.objectives.where('nodeId').equals('seed:A').count()).toBe(1));
    expect(await db.tombstones.count()).toBe(0);
  });
});
