import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/core/db/schema';
import {
  AREA_IDS,
  addFromCatalog,
  addMissingSeed,
  buildSeedRecords,
  ensureSeeded,
  listCatalog,
  seedId,
  upgradeSeed,
} from '../src/core/seed/seed';
import { V1_CURRICULUM, V1_EDGES } from '../src/core/seed/legacy-v1';
import { checkIntegrity } from '../src/core/backup/integrity';
import { dumpDb } from '../src/core/backup/dump';
import * as repo from '../src/core/db/repo';
import type { SkillNode } from '../src/core/db/types';
import { resetDb } from './helpers';

beforeEach(resetDb);

const empty = { assessments: [], attachments: [], meta: [], tombstones: [] };

describe('curriculum 2031', () => {
  it('cinque aree con i pesi del piano, struttura integra, tutto in bozza', () => {
    const r = buildSeedRecords();
    expect(checkIntegrity({ ...r, ...empty })).toEqual([]);
    const roots = r.nodes.filter((n) => !n.parentId);
    expect(roots.map((n) => [n.title, n.weight])).toEqual([
      ['Terapia del dolore e cure palliative', 30],
      ['POCUS ed ecografia clinica', 25],
      ['Mesoterapia antalgica', 15],
      ['IA applicata alla medicina', 10],
      ['Medicina generale', 20],
    ]);
    expect(roots.reduce((s, n) => s + (n.weight ?? 0), 0)).toBe(100);
    expect(r.nodes.every((n) => n.status === 'draft' && !n.focus)).toBe(true);
    expect(r.objectives.length).toBeGreaterThan(100);
    expect(r.objectives.every((o) => o.achievedAt === null)).toBe(true);
    expect(new Set(r.nodes.map((n) => n.id)).size).toBe(r.nodes.length);
    expect(new Set(r.objectives.map((o) => o.id)).size).toBe(r.objectives.length);
  });

  it('area A sulle cinque aree del master; POCUS con i quattro livelli', () => {
    const r = buildSeedRecords();
    const kids = (id: string) => r.nodes.filter((n) => n.parentId === id).map((n) => n.title);
    expect(kids(seedId('A'))).toEqual([
      'La rete dei servizi',
      'Diritti e doveri in sanità',
      'Valutazione e nozioni cliniche',
      'La comunicazione',
      'La gestione della terapia',
    ]);
    const fast = r.objectives.filter((o) => o.nodeId === seedId('B.fast')).map((o) => o.text.split(':')[0]);
    expect(fast).toEqual(['Teoria', 'Interpretazione', 'Acquisizione', 'Esecuzione']);
    expect(r.activities.map((a) => a.kind)).toEqual(['master', 'course']);
    expect(r.activities[1].startDate).toBe('2027-01-24');
  });

  it('seed idempotente e mai su archivio già popolato', async () => {
    expect(await ensureSeeded()).toBe(true);
    const count = await db.nodes.count();
    expect(await ensureSeeded()).toBe(false);
    expect(await db.nodes.count()).toBe(count);
    expect(await db.activities.count()).toBe(2);

    await resetDb();
    await repo.createNode({ parentId: null, title: 'Mio nodo' });
    expect(await ensureSeeded()).toBe(false);
    expect(await db.nodes.count()).toBe(1);
  });

  it('ripristina solo gli elementi mancanti, obiettivi compresi', async () => {
    await ensureSeeded();
    const before = await db.objectives.count();
    await repo.deleteNode(seedId('D'));
    const r = await addMissingSeed();
    expect(r.nodes).toBe(12);
    expect(await db.objectives.count()).toBe(before);
    expect(checkIntegrity(await dumpDb())).toEqual([]);
    expect((await addMissingSeed()).nodes).toBe(0);
  });
});

describe('catalogo', () => {
  it('innesta una disciplina sotto la sua area, con i collegamenti v1', async () => {
    await ensureSeeded();
    const cardio = (await listCatalog()).find((c) => c.slug === 'cardio')!;
    expect(cardio.present).toBe(false);
    expect(await addFromCatalog('cardio')).toBe(cardio.size);
    expect((await db.nodes.get(seedId('cardio')))!.parentId).toBe(seedId('E'));
    expect((await db.edges.toArray()).some((e) => e.source === seedId('cardio.ecg') && e.target === seedId('cardio.fa'))).toBe(true);
    expect((await listCatalog()).find((c) => c.slug === 'cardio')!.present).toBe(true);
    expect(await addFromCatalog('cardio')).toBe(0);
    await addFromCatalog('cat.eco-msk');
    expect((await db.nodes.get(seedId('cat.eco-msk')))!.parentId).toBe(seedId('B'));
    expect(checkIntegrity(await dumpDb())).toEqual([]);
  });
});

describe('migrazione dal curriculum v1', () => {
  async function seedV1() {
    const ts = '2026-11-21T10:00:00.000Z';
    const nodes: SkillNode[] = [];
    const walk = (list: typeof V1_CURRICULUM, parentId: string | null) =>
      list.forEach((n, order) => {
        nodes.push({ id: seedId(n.slug), parentId, title: n.title, description: '', tags: n.tags ?? [], timeCritical: n.timeCritical ?? false, status: 'draft', order, sourceIds: [], weight: null, focus: false, createdAt: ts, updatedAt: ts });
        if (n.children) walk(n.children, seedId(n.slug));
      });
    walk(V1_CURRICULUM, null);
    await db.nodes.bulkAdd(nodes);
    await db.edges.bulkAdd(V1_EDGES.map((e) => ({ id: seedId(`edge.${e.kind}.${e.from}.${e.to}`), source: seedId(e.from), target: seedId(e.to), kind: e.kind, note: '', createdAt: ts, updatedAt: ts })));
    await db.meta.put({ key: 'seedVersion', value: 1 });
  }

  it('sostituisce i nodi v1 intatti e conserva quelli modificati con i loro antenati', async () => {
    await seedV1();
    await repo.updateNode(seedId('cardio.ecg'), { description: 'Mie note' });
    await repo.addObjective(seedId('nefro.ckd'), 'Mio obiettivo');
    const mine = await repo.createNode({ parentId: seedId('pocus'), title: 'Nodo mio' });

    const r = await upgradeSeed();
    expect(r!.removed).toBeGreaterThan(50);
    for (const id of ['cardio', 'cardio.ecg', 'nefro', 'nefro.ckd', 'pocus']) expect(await db.nodes.get(seedId(id))).toBeTruthy();
    expect(await db.nodes.get(mine.id)).toBeTruthy();
    expect(await db.nodes.get(seedId('cardio.holter'))).toBeUndefined();
    expect(await db.nodes.get(seedId('derma'))).toBeUndefined();
    for (const id of AREA_IDS) expect(await db.nodes.get(id)).toBeTruthy();
    expect((await db.meta.get('seedVersion'))!.value).toBe(2);
    expect(await db.tombstones.get(`nodes:${seedId('derma')}`)).toBeTruthy();
    expect(checkIntegrity(await dumpDb())).toEqual([]);
    expect((await db.snapshots.toArray()).some((s) => s.reason.includes('2031'))).toBe(true);
    expect(await upgradeSeed()).toBeNull();
  });
});
