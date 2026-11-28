import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/core/db/schema';
import * as repo from '../src/core/db/repo';
import { resetDb } from './helpers';

beforeEach(resetDb);

describe('nodi', () => {
  it('crea radici e figli con ordine progressivo', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    const b = await repo.createNode({ parentId: null, title: 'B' });
    const c1 = await repo.createNode({ parentId: a.id, title: 'C1' });
    const c2 = await repo.createNode({ parentId: a.id, title: 'C2' });
    expect([a.order, b.order]).toEqual([0, 1]);
    expect([c1.order, c2.order]).toEqual([0, 1]);
    expect(c1.status).toBe('draft');
  });

  it('rifiuta titoli vuoti e genitori inesistenti', async () => {
    await expect(repo.createNode({ parentId: null, title: '  ' })).rejects.toBeInstanceOf(repo.DataError);
    await expect(repo.createNode({ parentId: 'nope', title: 'X' })).rejects.toBeInstanceOf(repo.DataError);
  });

  it('aggiorna, normalizza tag e aggiorna updatedAt', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    await new Promise((r) => setTimeout(r, 5));
    await repo.updateNode(a.id, { title: ' A2 ', tags: ['ECG', 'ecg', ' '], timeCritical: true });
    const n = (await db.nodes.get(a.id))!;
    expect(n.title).toBe('A2');
    expect(n.tags).toEqual(['ecg']);
    expect(n.timeCritical).toBe(true);
    expect(n.updatedAt > a.updatedAt).toBe(true);
  });

  it('impedisce di spostare un nodo in un discendente', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    const b = await repo.createNode({ parentId: a.id, title: 'B' });
    const c = await repo.createNode({ parentId: b.id, title: 'C' });
    await expect(repo.moveNode(a.id, c.id)).rejects.toThrow(/discendente/);
    await repo.moveNode(c.id, null);
    expect((await db.nodes.get(c.id))!.parentId).toBeNull();
  });

  it('riordina tra fratelli', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    const b = await repo.createNode({ parentId: null, title: 'B' });
    await repo.reorderNode(b.id, -1);
    expect((await db.nodes.get(b.id))!.order).toBe(0);
    expect((await db.nodes.get(a.id))!.order).toBe(1);
  });

  it('eliminazione a cascata con snapshot automatico', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    const b = await repo.createNode({ parentId: a.id, title: 'B' });
    const other = await repo.createNode({ parentId: null, title: 'Other' });
    await repo.addObjective(b.id, 'obiettivo');
    await repo.addAssessment(b.id, { type: 'flashcard', prompt: 'q', answer: 'r' });
    await repo.addAttachment(b.id, new Blob(['abc'], { type: 'text/plain' }), 'f.txt');
    await repo.addEdge(other.id, b.id, 'prerequisite');
    const bundle = await repo.deleteNode(a.id);
    expect(bundle.nodes).toHaveLength(2);
    expect(await db.tombstones.count()).toBe(repo.bundleSize(bundle));
    expect(await db.nodes.count()).toBe(1);
    expect(await db.edges.count()).toBe(0);
    expect(await db.objectives.count()).toBe(0);
    expect(await db.assessments.count()).toBe(0);
    expect(await db.attachments.count()).toBe(0);
    expect(await db.snapshots.count()).toBe(1);
  });
});

describe('collegamenti', () => {
  it('blocca autocollegamenti, duplicati e cicli di prerequisiti', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    const b = await repo.createNode({ parentId: null, title: 'B' });
    const c = await repo.createNode({ parentId: null, title: 'C' });
    await expect(repo.addEdge(a.id, a.id, 'crosslink')).rejects.toThrow();
    await repo.addEdge(a.id, b.id, 'prerequisite');
    await repo.addEdge(b.id, c.id, 'prerequisite');
    await expect(repo.addEdge(a.id, b.id, 'prerequisite')).rejects.toThrow(/già/);
    await expect(repo.addEdge(c.id, a.id, 'prerequisite')).rejects.toThrow(/ciclo/);
    await repo.addEdge(a.id, c.id, 'crosslink');
    await expect(repo.addEdge(c.id, a.id, 'crosslink')).rejects.toThrow(/già/);
  });
});

describe('obiettivi, verifiche, fonti', () => {
  it('riordina gli obiettivi', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    const o1 = await repo.addObjective(a.id, 'uno');
    const o2 = await repo.addObjective(a.id, 'due');
    await repo.moveObjective(o2.id, -1);
    expect((await db.objectives.get(o2.id))!.order).toBe(0);
    expect((await db.objectives.get(o1.id))!.order).toBe(1);
  });

  it('eliminare una fonte la scollega dai nodi', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    const s = await repo.createSource({ title: 'Linea guida X', publisher: 'ESC', year: 2024 });
    await repo.linkSource(a.id, s.id);
    await repo.linkSource(a.id, s.id);
    expect((await db.nodes.get(a.id))!.sourceIds).toEqual([s.id]);
    await repo.deleteSource(s.id);
    expect((await db.nodes.get(a.id))!.sourceIds).toEqual([]);
    expect(await db.sources.count()).toBe(0);
  });

  it('rifiuta allegati oltre il limite', async () => {
    const a = await repo.createNode({ parentId: null, title: 'A' });
    const big = { size: repo.MAX_ATTACHMENT_BYTES + 1, type: 'x' } as Blob;
    await expect(repo.addAttachment(a.id, big, 'big.bin')).rejects.toThrow(/grande/);
  });
});
