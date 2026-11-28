import Dexie, { type Table } from 'dexie';
import type {
  Activity,
  Assessment,
  Attachment,
  LocalEntry,
  MetaEntry,
  Objective,
  SkillEdge,
  SkillNode,
  Snapshot,
  Source,
  Tombstone,
} from './types';

export const DB_NAME = 'medical-learning-os';

export class LearningDB extends Dexie {
  nodes!: Table<SkillNode, string>;
  edges!: Table<SkillEdge, string>;
  objectives!: Table<Objective, string>;
  sources!: Table<Source, string>;
  assessments!: Table<Assessment, string>;
  attachments!: Table<Attachment, string>;
  tombstones!: Table<Tombstone, string>;
  activities!: Table<Activity, string>;
  snapshots!: Table<Snapshot, string>;
  meta!: Table<MetaEntry, string>;
  local!: Table<LocalEntry, string>;

  constructor(name = DB_NAME) {
    super(name);
    // Regola: mai modificare una versione già rilasciata; aggiungere version(n+1) con upgrade.
    this.version(1).stores({
      nodes: 'id, parentId, updatedAt, *tags',
      edges: 'id, source, target, kind',
      objectives: 'id, nodeId',
      sources: 'id, title, updatedAt',
      assessments: 'id, nodeId, type, status',
      attachments: 'id, nodeId',
      snapshots: 'id, createdAt',
      meta: 'key',
    });

    // v2: tombstone, impostazioni locali, allegati collegati alle verifiche, snapshot per categoria
    this.version(2)
      .stores({
        attachments: 'id, nodeId, assessmentId',
        tombstones: 'id, table, recordId, deletedAt',
        local: 'key',
      })
      .upgrade(async (tx) => {
        await tx.table('attachments').toCollection().modify((a: Attachment) => {
          if (a.assessmentId === undefined) a.assessmentId = null;
        });
        const le = await tx.table('meta').get('lastExportAt');
        if (le) {
          await tx.table('local').put({ key: 'lastExportAt', value: le.value });
          await tx.table('meta').delete('lastExportAt');
        }
        await tx.table('snapshots').toCollection().modify((s: Partial<Snapshot>) => {
          s.kind ??= s.reason?.includes('giornaliero') ? 'daily' : 'operation';
          s.fingerprint ??= '';
          s.bytes ??= 0;
        });
      });

    // v3: progressi (obiettivi raggiunti), focus, pesi delle aree, attività formative
    this.version(3)
      .stores({ activities: 'id, areaId, status' })
      .upgrade(async (tx) => {
        await tx.table('nodes').toCollection().modify((n: Partial<SkillNode>) => {
          if (n.weight === undefined) n.weight = null;
          if (n.focus === undefined) n.focus = false;
        });
        await tx.table('objectives').toCollection().modify((o: Partial<Objective>) => {
          if (o.achievedAt === undefined) o.achievedAt = null;
        });
      });
  }
}

export const db = new LearningDB();

/** Tabelle incluse in backup/snapshot (esclusi snapshots e local, che restano sul dispositivo). */
export const DATA_TABLES = [
  'nodes',
  'edges',
  'objectives',
  'sources',
  'assessments',
  'attachments',
  'meta',
  'tombstones',
  'activities',
] as const;
export type DataTable = (typeof DATA_TABLES)[number];
