import { beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { db, DB_NAME, LearningDB } from '../src/core/db/schema';
import * as repo from '../src/core/db/repo';
import { ensureSeeded, seedId } from '../src/core/seed/seed';
import { applyImport, exportBackup, parseBackup, repairArchive, verifyArchive } from '../src/core/backup/backup';
import { dumpDb, replaceAll } from '../src/core/backup/dump';
import { createSnapshot, listSnapshots, maybeDailySnapshot, RETENTION } from '../src/core/backup/snapshots';
import { AUTO_KEEP, lastBackupAt, runAutoBackup, setAutoBackupFolder, type DirHandle } from '../src/core/backup/autoBackup';
import { resetDb } from './helpers';

beforeEach(resetDb);

describe('eliminazioni e merge', () => {
  it('un backup vecchio importato in unione NON resuscita dati eliminati', async () => {
    await ensureSeeded();
    const { text } = await exportBackup();
    await repo.deleteNode(seedId('B'));
    expect(await db.nodes.get(seedId('B.fast'))).toBeUndefined();
    await applyImport(await parseBackup(text), 'merge');
    expect(await db.nodes.get(seedId('B'))).toBeUndefined();
    expect(await db.nodes.get(seedId('B.fast'))).toBeUndefined();
    expect(await db.nodes.get(seedId('A'))).toBeTruthy();
  });

  it("un'eliminazione arrivata da un altro dispositivo si propaga col merge", async () => {
    await ensureSeeded();
    const local = await dumpDb();
    await repo.deleteNode(seedId('C'));
    const { text } = await exportBackup(); // "altro dispositivo" con eliminazione
    await replaceAll(local); // torno allo stato precedente
    expect(await db.nodes.get(seedId('C'))).toBeTruthy();
    await applyImport(await parseBackup(text), 'merge');
    expect(await db.nodes.get(seedId('C'))).toBeUndefined();
    expect(await db.nodes.get(seedId('C.tecniche'))).toBeUndefined();
  });

  it('un record modificato DOPO un\'eliminazione remota sopravvive', async () => {
    await ensureSeeded();
    const local = await dumpDb();
    await repo.deleteNode(seedId('E.geriatria'));
    const { text } = await exportBackup();
    await replaceAll(local);
    await new Promise((r) => setTimeout(r, 5));
    await repo.updateNode(seedId('E.geriatria'), { description: 'modificata dopo' });
    await applyImport(await parseBackup(text), 'merge');
    expect((await db.nodes.get(seedId('E.geriatria')))?.description).toBe('modificata dopo');
    expect(await db.tombstones.get(`nodes:${seedId('E.geriatria')}`)).toBeUndefined();
  });
});

describe('annulla eliminazione', () => {
  it('ripristina sottoalbero, contenuti, collegamenti e rimuove i tombstone', async () => {
    await ensureSeeded();
    const id = seedId('B.fast');
    await repo.addObjective(id, 'obiettivo');
    const a = await repo.addAssessment(id, { type: 'visual_quiz', prompt: 'Che ritmo è?' });
    await repo.addAttachment(id, new Blob(['img'], { type: 'image/png' }), 'ecg.png', a.id);
    const before = await dumpDb();
    const bundle = await repo.deleteNode(seedId('B'));
    await repo.undoDelete(bundle);
    const after = await dumpDb();
    expect(after.nodes.length).toBe(before.nodes.length);
    expect(after.edges.length).toBe(before.edges.length);
    expect(after.attachments[0].assessmentId).toBe(a.id);
    expect(after.tombstones).toEqual([]);
  });

  it('fonte: annulla ricollega ai nodi', async () => {
    await ensureSeeded();
    const s = await repo.createSource({ title: 'LG' });
    await repo.linkSource(seedId('E.cronicita'), s.id);
    const b = await repo.deleteSource(s.id);
    await repo.undoDelete(b);
    expect((await db.nodes.get(seedId('E.cronicita')))!.sourceIds).toContain(s.id);
  });
});

describe('immagini nelle verifiche', () => {
  it('eliminare la verifica elimina le sue immagini; integrità rileva collegamenti errati', async () => {
    const n = await repo.createNode({ parentId: null, title: 'Derma' });
    const other = await repo.createNode({ parentId: null, title: 'Altro' });
    const a = await repo.addAssessment(n.id, { type: 'visual_quiz' });
    await expect(repo.addAttachment(other.id, new Blob(['x']), 'x.png', a.id)).rejects.toThrow(/Verifica/);
    await repo.addAttachment(n.id, new Blob(['x'], { type: 'image/jpeg' }), 'lesione.jpg', a.id);
    await repo.addAttachment(n.id, new Blob(['y']), 'note.pdf');
    await repo.removeAssessment(a.id);
    expect((await db.attachments.toArray()).map((x) => x.name)).toEqual(['note.pdf']);

    await db.attachments.toCollection().modify({ assessmentId: 'fantasma' });
    expect((await verifyArchive()).length).toBe(1);
    expect(await repairArchive()).toEqual([]);
    expect((await db.attachments.toArray())[0].assessmentId).toBeNull();
  });
});

describe('snapshot per categoria', () => {
  it('le eliminazioni in serie non cancellano i giornalieri', async () => {
    await maybeDailySnapshot();
    for (let i = 0; i < RETENTION.operation + 5; i++) await createSnapshot(`op${i}`, 'operation');
    const list = await listSnapshots();
    expect(list.filter((s) => s.kind === 'daily')).toHaveLength(1);
    expect(list.filter((s) => s.kind === 'operation')).toHaveLength(RETENTION.operation);
  });

  it('nessuno snapshot giornaliero se i dati non sono cambiati', async () => {
    await ensureSeeded();
    await createSnapshot('manuale', 'manual');
    expect(await maybeDailySnapshot()).toBe(false);
    await repo.createNode({ parentId: null, title: 'Nuovo' });
    expect(await maybeDailySnapshot()).toBe(true);
  });
});

describe('migrazione v1 → v2', () => {
  it('conserva i dati e sposta lastExportAt nelle impostazioni locali', async () => {
    db.close();
    await Dexie.delete(DB_NAME);
    const v1 = new Dexie(DB_NAME);
    v1.version(1).stores({
      nodes: 'id, parentId, updatedAt, *tags', edges: 'id, source, target, kind', objectives: 'id, nodeId',
      sources: 'id, title, updatedAt', assessments: 'id, nodeId, type, status', attachments: 'id, nodeId',
      snapshots: 'id, createdAt', meta: 'key',
    });
    await v1.table('nodes').add({ id: 'n1', parentId: null, title: 'Vecchio', description: '', tags: [], timeCritical: false, status: 'draft', order: 0, sourceIds: [], createdAt: 'a', updatedAt: 'a' });
    await v1.table('attachments').add({ id: 'f1', nodeId: 'n1', name: 'a.txt', mime: 'text/plain', size: 1, blob: new Blob(['a']), createdAt: 'a', updatedAt: 'a' });
    await v1.table('meta').put({ key: 'lastExportAt', value: '2026-01-01T00:00:00.000Z' });
    await v1.table('snapshots').add({ id: 's1', createdAt: 'a', reason: 'Snapshot automatico giornaliero', counts: {}, dump: {} });
    v1.close();

    const v2 = new LearningDB();
    await v2.open();
    expect(v2.verno).toBe(3);
    expect((await v2.nodes.get('n1'))!.focus).toBe(false);
    expect((await v2.nodes.get('n1'))!.weight).toBeNull();
    expect((await v2.nodes.get('n1'))!.title).toBe('Vecchio');
    expect((await v2.attachments.get('f1'))!.assessmentId).toBeNull();
    expect((await v2.local.get('lastExportAt'))!.value).toBe('2026-01-01T00:00:00.000Z');
    expect(await v2.meta.get('lastExportAt')).toBeUndefined();
    expect((await v2.snapshots.get('s1'))!.kind).toBe('daily');
    v2.close();
    await db.open();
  });

  it('accetta backup v1 (senza tombstone né assessmentId)', async () => {
    const v1file = { format: 'medical-learning-os', schemaVersion: 1, exportedAt: 'x', data: {
      nodes: [{ id: 'a', title: 'A' }],
      attachments: [{ id: 'f', nodeId: 'a', name: 'f.txt', size: 1, dataBase64: btoa('x') }],
    } };
    const p = await parseBackup(JSON.stringify(v1file));
    expect(p.issues).toEqual([]);
    expect(p.dump.attachments[0].assessmentId).toBeNull();
    expect(p.dump.tombstones).toEqual([]);
  });
});

/** Cartella finta in memoria con l'interfaccia File System Access. */
function fakeDir(perm: 'granted' | 'prompt' = 'granted') {
  const files = new Map<string, string>();
  const h: DirHandle & { files: Map<string, string>; perm: string } = {
    name: 'OneDrive/MedLearn', files, perm,
    queryPermission: async () => h.perm as 'granted',
    requestPermission: async () => ((h.perm = 'granted'), 'granted'),
    getFileHandle: async (name) => ({
      createWritable: async () => {
        let buf = '';
        return { write: async (d: string) => void (buf += d), close: async () => void files.set(name, buf) };
      },
    }),
    values: async function* () { for (const name of files.keys()) yield { kind: 'file', name }; },
    removeEntry: async (name) => void files.delete(name),
  };
  return h;
}

describe('backup automatico su cartella', () => {
  it('scrive un file valido, salta se nulla è cambiato, ruota i vecchi', async () => {
    await ensureSeeded();
    expect(await runAutoBackup()).toBe('no-folder');
    const dir = fakeDir();
    await setAutoBackupFolder(dir, { persist: false });
    expect(await runAutoBackup()).toBe('written');
    const [name, text] = [...dir.files.entries()][0];
    expect(name).toMatch(/^medical-learning-os_auto_\d{4}-\d{2}-\d{2}\.json$/);
    expect((await parseBackup(text)).checksumOk).toBe(true);
    expect(await lastBackupAt()).toBeTruthy();

    expect(await runAutoBackup({ ignoreThrottle: true })).toBe('unchanged');
    expect(await runAutoBackup()).toBe('throttled');

    for (let i = 0; i < AUTO_KEEP + 4; i++) dir.files.set(`medical-learning-os_auto_2020-01-${String(i + 1).padStart(2, '0')}.json`, '{}');
    dir.files.set('altro-file.txt', 'non toccare');
    await repo.createNode({ parentId: null, title: 'cambio' });
    expect(await runAutoBackup({ ignoreThrottle: true })).toBe('written');
    const autos = [...dir.files.keys()].filter((k) => k.includes('_auto_'));
    expect(autos).toHaveLength(AUTO_KEEP);
    expect(autos).toContain(name);
    expect(dir.files.has('altro-file.txt')).toBe(true);
  });

  it('senza permesso non scrive', async () => {
    await setAutoBackupFolder(fakeDir('prompt'), { persist: false });
    expect(await runAutoBackup({ force: true })).toBe('no-permission');
  });
});
