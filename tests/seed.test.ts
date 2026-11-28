import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/core/db/schema';
import { addMissingSeed, buildSeedRecords, ensureSeeded, seedId } from '../src/core/seed/seed';
import { checkIntegrity } from '../src/core/backup/integrity';
import { dumpDb } from '../src/core/backup/dump';
import * as repo from '../src/core/db/repo';
import { resetDb } from './helpers';

beforeEach(resetDb);

describe('curriculum iniziale', () => {
  it('ha struttura integra e nessun contenuto clinico', () => {
    const { nodes, edges, sources } = buildSeedRecords();
    const issues = checkIntegrity({ nodes, edges, sources, objectives: [], assessments: [], attachments: [], meta: [], tombstones: [] });
    expect(issues).toEqual([]);
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
    expect(nodes.every((n) => n.status === 'draft' && n.description === '')).toBe(true);
    const roots = nodes.filter((n) => !n.parentId).map((n) => n.title);
    for (const t of ['POCUS', 'Cardiologia', 'Farmacologia', 'Ragionamento clinico', 'Informatica medica'])
      expect(roots).toContain(t);
  });

  it('seed idempotente e mai su archivio già popolato', async () => {
    expect(await ensureSeeded()).toBe(true);
    const count = await db.nodes.count();
    expect(await ensureSeeded()).toBe(false);
    expect(await db.nodes.count()).toBe(count);

    await resetDb();
    await repo.createNode({ parentId: null, title: 'Mio nodo' });
    expect(await ensureSeeded()).toBe(false);
    expect(await db.nodes.count()).toBe(1);
  });

  it('ripristina solo i nodi seed mancanti', async () => {
    await ensureSeeded();
    const before = await db.nodes.count();
    await repo.deleteNode(seedId('cardio'));
    const after = await db.nodes.count();
    expect(after).toBeLessThan(before);
    const added = await addMissingSeed();
    expect(added.nodes).toBe(before - after);
    expect(await db.nodes.count()).toBe(before);
    expect(checkIntegrity(await dumpDb())).toEqual([]);
    expect((await addMissingSeed()).nodes).toBe(0);
  });
});
