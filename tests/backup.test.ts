import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/core/db/schema';
import * as repo from '../src/core/db/repo';
import { ensureSeeded, seedId } from '../src/core/seed/seed';
import { applyImport, exportBackup, parseBackup } from '../src/core/backup/backup';
import { curriculumToMarkdown } from '../src/core/backup/markdown';
import { dumpDb } from '../src/core/backup/dump';
import { listSnapshots, maybeDailySnapshot, RETENTION, createSnapshot, restoreSnapshot } from '../src/core/backup/snapshots';
import { resetDb } from './helpers';

beforeEach(resetDb);

async function populate() {
  await ensureSeeded();
  const n = seedId('A.farmacologia');
  await repo.updateNode(n, { description: 'Note personali', status: 'reviewed' });
  await repo.addObjective(n, 'Riconoscere i ritmi principali');
  await repo.addAssessment(n, { type: 'free_recall', prompt: 'Domanda', answer: 'Risposta' });
  await repo.addAttachment(n, new Blob([new Uint8Array([0, 1, 2, 250, 255])], { type: 'application/octet-stream' }), 'bin.dat');
  return n;
}

describe('backup JSON', () => {
  it('roundtrip export → import replace identico (allegati inclusi)', async () => {
    await populate();
    const before = await dumpDb();
    const { text, filename } = await exportBackup();
    expect(filename).toMatch(/^medical-learning-os_.*\.json$/);

    await resetDb();
    const parsed = await parseBackup(text);
    expect(parsed.checksumOk).toBe(true);
    expect(parsed.issues).toEqual([]);
    await applyImport(parsed, 'replace');

    const after = await dumpDb();
    expect(after.nodes.length).toBe(before.nodes.length);
    expect(after.edges.length).toBe(before.edges.length);
    expect(after.objectives).toEqual(before.objectives);
    expect(after.assessments).toEqual(before.assessments);
    const att = after.attachments[0];
    expect([...new Uint8Array(await att.blob.arrayBuffer())]).toEqual([0, 1, 2, 250, 255]);
    expect((await db.nodes.get(seedId('A.farmacologia')))!.description).toBe('Note personali');
  });

  it('rifiuta file non validi o di versione futura', async () => {
    await expect(parseBackup('non json')).rejects.toThrow(/JSON/);
    await expect(parseBackup('{"format":"altro"}')).rejects.toThrow(/non valido/);
    const future = JSON.stringify({ format: 'medical-learning-os', schemaVersion: 99, exportedAt: 'x', data: {} });
    await expect(parseBackup(future)).rejects.toThrow(/più recente/);
  });

  it('segnala checksum alterato senza bloccare', async () => {
    await populate();
    const { text } = await exportBackup();
    const obj = JSON.parse(text);
    obj.data.nodes[0].title = 'Modificato a mano';
    const parsed = await parseBackup(JSON.stringify(obj));
    expect(parsed.checksumOk).toBe(false);
  });

  it('rileva problemi di integrità e importa solo con riparazione', async () => {
    const file = {
      format: 'medical-learning-os',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: {
        nodes: [
          { id: 'a', title: 'A', parentId: 'manca' },
          { id: 'b', title: 'B', sourceIds: ['fantasma'] },
        ],
        edges: [
          { id: 'e1', source: 'a', target: 'b', kind: 'prerequisite' },
          { id: 'e2', source: 'b', target: 'a', kind: 'prerequisite' },
          { id: 'e3', source: 'a', target: 'zzz', kind: 'crosslink' },
        ],
        objectives: [{ id: 'o1', nodeId: 'zzz', text: 'orfano' }],
      },
    };
    const parsed = await parseBackup(JSON.stringify(file));
    expect(parsed.checksumOk).toBeNull();
    expect(parsed.issues.length).toBeGreaterThanOrEqual(4);
    await expect(applyImport(parsed, 'replace')).rejects.toThrow(/integrità/);
    await applyImport(parsed, 'replace', { repair: true });
    const d = await dumpDb();
    expect(d.nodes.find((n) => n.id === 'a')!.parentId).toBeNull();
    expect(d.nodes.find((n) => n.id === 'b')!.sourceIds).toEqual([]);
    expect(d.edges.map((e) => e.id)).toEqual(['e1']);
    expect(d.objectives).toEqual([]);
  });

  it('merge: vince il record più recente, i dati locali non presenti restano', async () => {
    const n = await populate();
    const { text } = await exportBackup();
    await new Promise((r) => setTimeout(r, 5));
    await repo.updateNode(n, { title: 'Titolo locale più recente' });
    const mine = await repo.createNode({ parentId: null, title: 'Solo locale' });
    const parsed = await parseBackup(text);
    await applyImport(parsed, 'merge');
    expect((await db.nodes.get(n))!.title).toBe('Titolo locale più recente');
    expect(await db.nodes.get(mine.id)).toBeTruthy();
  });
});

describe('snapshot', () => {
  it('import replace crea snapshot ripristinabile', async () => {
    await populate();
    const count = await db.nodes.count();
    const empty = JSON.stringify({ format: 'medical-learning-os', schemaVersion: 1, exportedAt: 'x', data: {} });
    await applyImport(await parseBackup(empty), 'replace');
    expect(await db.nodes.count()).toBe(0);
    const [snap] = await listSnapshots();
    expect(snap.reason).toMatch(/importare/);
    await restoreSnapshot(snap.id);
    expect(await db.nodes.count()).toBe(count);
    expect(await db.attachments.count()).toBe(1);
  });

  it('rispetta la conservazione per categoria e snapshot giornaliero una volta sola', async () => {
    expect(await maybeDailySnapshot()).toBe(true);
    expect(await maybeDailySnapshot()).toBe(false);
    for (let i = 0; i < RETENTION.operation + 3; i++) await createSnapshot(`s${i}`);
    expect(await db.snapshots.count()).toBe(RETENTION.operation + 1);
  });
});

describe('markdown', () => {
  it('esporta gerarchia, obiettivi, verifiche e fonti', async () => {
    await populate();
    const md = curriculumToMarkdown(await dumpDb());
    expect(md).toContain('## Terapia del dolore e cure palliative');
    expect(md).toContain('Peso: 30%');
    expect(md).toContain('#### Farmacologia degli analgesici');
    expect(md).toContain('- [ ] Riconoscere i ritmi principali');
    expect(md).toContain('## Attività formative');
    expect(md).toContain('**Propedeutica a:**');
    expect(md).toContain('International Consensus Guidelines');
  });
});
