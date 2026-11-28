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
  it('mostra il curriculum e crea una nuova disciplina persistita', async () => {
    render(<App />);
    expect(await screen.findByText('POCUS')).toBeTruthy();
    expect(await screen.findByText(/Non hai ancora fatto un backup/)).toBeTruthy();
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
    await addObjective('seed:pocus.fast', 'Obiettivo da annullare');
    window.location.hash = '#/curriculum/seed%3Apocus.fast';
    render(<App />);
    await screen.findByDisplayValue('Obiettivo da annullare');
    await act(async () => fireEvent.click(screen.getByLabelText('Elimina obiettivo')));
    await waitFor(async () => expect(await db.objectives.count()).toBe(0));
    await act(async () => fireEvent.click(await screen.findByText('Annulla')));
    await waitFor(async () => expect(await db.objectives.count()).toBe(1));
    expect(await db.tombstones.count()).toBe(0);
  });
});
