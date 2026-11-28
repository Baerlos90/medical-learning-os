/** Modello dati — schema v1. Ogni record ha id stabile + timestamp ISO per merge/sync futura. */

export type ContentStatus = 'draft' | 'reviewed' | 'outdated';
export type EdgeKind = 'prerequisite' | 'crosslink';
export type EpistemicStatus = 'unverified' | 'verified' | 'outdated' | 'superseded';
export type AssessmentType =
  | 'free_recall'
  | 'flashcard'
  | 'visual_quiz'
  | 'procedure'
  | 'case'
  | 'ddx'
  | 'transfer';

export interface SkillNode {
  id: string;
  parentId: string | null;
  title: string;
  description: string;
  tags: string[];
  timeCritical: boolean;
  status: ContentStatus;
  order: number;
  sourceIds: string[];
  createdAt: string;
  updatedAt: string;
}

/** prerequisite: `source` è prerequisito di `target`. crosslink: non orientato. */
export interface SkillEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface Objective {
  id: string;
  nodeId: string;
  text: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface Source {
  id: string;
  title: string;
  publisher: string;
  year: number | null;
  url: string;
  page: string;
  version: string;
  verifiedAt: string | null;
  epistemicStatus: EpistemicStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  nodeId: string;
  /** Se valorizzato l'allegato è il materiale di una verifica (es. immagine di un quiz visivo). */
  assessmentId: string | null;
  name: string;
  mime: string;
  size: number;
  blob: Blob;
  createdAt: string;
  updatedAt: string;
}

/** Verifica collegata a un nodo. In M3 ogni verifica diventa un'unità FSRS (tabella cards). */
export interface Assessment {
  id: string;
  nodeId: string;
  type: AssessmentType;
  prompt: string;
  answer: string;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

/** Tabelle di dati che possono ricevere un tombstone. */
export type RecordTable = 'nodes' | 'edges' | 'objectives' | 'sources' | 'assessments' | 'attachments';

/** Registro delle eliminazioni: impedisce che un merge con un backup vecchio resusciti dati cancellati. */
export interface Tombstone {
  id: string; // `${table}:${recordId}`
  table: RecordTable;
  recordId: string;
  deletedAt: string;
}

/** Impostazioni del singolo dispositivo (non esportate): ultimo export, cartella backup automatico… */
export interface LocalEntry {
  key: string;
  value: unknown;
}

/** Dump completo in memoria (Blob nativi). Usato da snapshot e backup. */
export interface DbDump {
  nodes: SkillNode[];
  edges: SkillEdge[];
  objectives: Objective[];
  sources: Source[];
  assessments: Assessment[];
  attachments: Attachment[];
  meta: MetaEntry[];
  tombstones: Tombstone[];
}

export type SnapshotKind = 'daily' | 'operation' | 'manual';

export interface Snapshot {
  id: string;
  createdAt: string;
  reason: string;
  kind: SnapshotKind;
  /** Impronta dei dati: evita snapshot giornalieri identici. */
  fingerprint: string;
  bytes: number;
  counts: Record<string, number>;
  dump: DbDump;
}

export const STATUS_LABEL: Record<ContentStatus, string> = {
  draft: 'Bozza',
  reviewed: 'Revisionato',
  outdated: 'Da aggiornare',
};

export const EPISTEMIC_LABEL: Record<EpistemicStatus, string> = {
  unverified: 'Da verificare',
  verified: 'Verificata',
  outdated: 'Da aggiornare',
  superseded: 'Superata',
};

export const ASSESSMENT_LABEL: Record<AssessmentType, string> = {
  free_recall: 'Richiamo libero',
  flashcard: 'Flashcard',
  visual_quiz: 'Quiz visivo',
  procedure: 'Procedura',
  case: 'Caso clinico',
  ddx: 'Diagnosi differenziale',
  transfer: 'Transfer test',
};

export const LEVEL_LABEL = ['Disciplina', 'Competenza', 'Sottocompetenza'] as const;
export const levelLabel = (depth: number) => LEVEL_LABEL[Math.min(depth, 2)];
