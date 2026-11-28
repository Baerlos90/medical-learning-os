/**
 * Curriculum iniziale v1 (v0.1–v0.2): resta per due motivi.
 * 1. Migrazione: riconoscere i nodi v1 non modificati e sostituirli con il curriculum 2031.
 * 2. Catalogo: discipline aggiuntive da innestare nel percorso con un clic (stessi ID `seed:<slug>`).
 */

export interface V1Node {
  slug: string;
  title: string;
  timeCritical?: boolean;
  tags?: string[];
  children?: V1Node[];
}

const leaf = (slug: string, title: string, extra: Partial<V1Node> = {}): V1Node => ({ slug, title, ...extra });

export const V1_CURRICULUM: V1Node[] = [
  {
    slug: 'pocus', title: 'POCUS', tags: ['ecografia'], children: [
      leaf('pocus.fast', 'FAST', { timeCritical: true }),
      leaf('pocus.tvp', 'TVP'),
      leaf('pocus.aorta', 'Aorta', { timeCritical: true }),
      leaf('pocus.idronefrosi', 'Idronefrosi'),
      leaf('pocus.pelvi', 'Pelvi femminile'),
      leaf('pocus.polmone', 'Ecografia polmonare'),
      leaf('pocus.accessi', 'Accessi vascolari ecoguidati'),
    ],
  },
  {
    slug: 'palliative', title: 'Cure palliative e terapia del dolore', children: [
      leaf('palliative.cure', 'Cure palliative'),
      leaf('palliative.dolore', 'Medicina del dolore'),
      leaf('palliative.oppioidi', 'Oppioidi'),
    ],
  },
  {
    slug: 'farmaco', title: 'Farmacologia', children: [
      leaf('farmaco.rcp', 'RCP'),
      leaf('farmaco.posologie', 'Posologie'),
      leaf('farmaco.ckd', 'Farmaci in CKD e dialisi'),
      leaf('farmaco.interazioni', 'Interazioni'),
      leaf('farmaco.gravidanza', 'Farmaci in gravidanza'),
      leaf('farmaco.deprescribing', 'Deprescribing'),
      leaf('farmaco.antibiotici', 'Antibiotici'),
      leaf('farmaco.aifa', 'AIFA'),
    ],
  },
  {
    slug: 'cardio', title: 'Cardiologia', children: [
      leaf('cardio.ecg', 'ECG dalle basi'),
      leaf('cardio.abpm', 'ABPM'),
      leaf('cardio.holter', 'Holter'),
      leaf('cardio.ergometria', 'Ergometria'),
      leaf('cardio.scompenso', 'Scompenso cardiaco'),
      leaf('cardio.fa', 'Fibrillazione atriale'),
      leaf('cardio.doac', 'DOAC'),
      leaf('cardio.ipertensione', 'Ipertensione'),
      leaf('cardio.prevenzione', 'Prevenzione cardiovascolare'),
    ],
  },
  {
    slug: 'derma', title: 'Dermatologia', children: [
      leaf('derma.dermoscopia', 'Dermoscopia', { tags: ['quiz-fotografici'] }),
      leaf('derma.medicazioni', 'Medicazioni'),
    ],
  },
  {
    slug: 'nefro', title: 'Nefrologia', children: [
      leaf('nefro.elettroliti', 'Elettroliti'),
      leaf('nefro.ematuria', 'Ematuria'),
      leaf('nefro.ckd', 'CKD'),
      leaf('nefro.aki', 'AKI'),
    ],
  },
  {
    slug: 'endo', title: 'Diabetologia ed endocrinologia', children: [
      leaf('endo.diabete', 'Diabetologia'),
      leaf('endo.insulina', 'Insulina'),
      leaf('endo.endocrinologia', 'Endocrinologia'),
      leaf('endo.osteoporosi', 'Osteoporosi'),
    ],
  },
  {
    slug: 'msk', title: 'Semeiotica muscoloscheletrica', children: [
      leaf('msk.spalla', 'Spalla'),
      leaf('msk.ginocchio', 'Ginocchio'),
      leaf('msk.caviglia', 'Caviglia'),
      leaf('msk.anca', 'Anca'),
      leaf('msk.rachide', 'Rachide'),
    ],
  },
  { slug: 'urgenze', title: 'Urgenze territoriali', timeCritical: true },
  { slug: 'pneumo', title: 'Pneumologia', children: [leaf('pneumo.spirometria', 'Spirometria')] },
  { slug: 'infetti', title: 'Infettivologia', children: [leaf('infetti.vaccinazioni', 'Vaccinazioni')] },
  { slug: 'interna', title: 'Medicina interna' },
  { slug: 'geriatria', title: 'Geriatria' },
  { slug: 'neuro', title: 'Neurologia' },
  { slug: 'mentale', title: 'Salute mentale' },
  { slug: 'emato', title: 'Ematologia' },
  { slug: 'gastro', title: 'Gastroenterologia' },
  { slug: 'reuma', title: 'Reumatologia' },
  {
    slug: 'ragionamento', title: 'Ragionamento clinico', children: [
      leaf('ragionamento.ddx', 'Diagnosi differenziale'),
      leaf('ragionamento.bias', 'Bias cognitivi'),
      leaf('ragionamento.ebm', 'EBM'),
    ],
  },
  {
    slug: 'territorio', title: 'Medicina territoriale', children: [
      leaf('territorio.acn', 'ACN'),
      leaf('territorio.aip', 'AIP'),
      leaf('territorio.asuit', 'ASUIT'),
      leaf('territorio.normativa', 'Normativa italiana'),
    ],
  },
  {
    slug: 'informatica', title: 'Informatica medica', children: [
      leaf('informatica.ia', 'Intelligenza artificiale'),
      leaf('informatica.privacy', 'Privacy'),
    ],
  },
];

/** Collegamenti strutturali suggeriti (modificabili). prerequisite: from → to. */
export const V1_EDGES: { from: string; to: string; kind: 'prerequisite' | 'crosslink' }[] = [
  { from: 'cardio.ecg', to: 'cardio.holter', kind: 'prerequisite' },
  { from: 'cardio.ecg', to: 'cardio.ergometria', kind: 'prerequisite' },
  { from: 'cardio.ecg', to: 'cardio.fa', kind: 'prerequisite' },
  { from: 'endo.diabete', to: 'endo.insulina', kind: 'prerequisite' },
  { from: 'cardio.fa', to: 'cardio.doac', kind: 'crosslink' },
  { from: 'cardio.doac', to: 'farmaco.ckd', kind: 'crosslink' },
  { from: 'nefro.ckd', to: 'farmaco.ckd', kind: 'crosslink' },
  { from: 'palliative.oppioidi', to: 'farmaco.ckd', kind: 'crosslink' },
  { from: 'cardio.abpm', to: 'cardio.ipertensione', kind: 'crosslink' },
  { from: 'pocus.polmone', to: 'cardio.scompenso', kind: 'crosslink' },
  { from: 'pocus.idronefrosi', to: 'nefro.aki', kind: 'crosslink' },
  { from: 'farmaco.antibiotici', to: 'infetti', kind: 'crosslink' },
  { from: 'farmaco.deprescribing', to: 'geriatria', kind: 'crosslink' },
  { from: 'endo.diabete', to: 'nefro.ckd', kind: 'crosslink' },
  { from: 'informatica.privacy', to: 'territorio.normativa', kind: 'crosslink' },
];

/** Fonti citate nel capitolato: solo titolo, da completare e verificare dall'utente. */
export const V1_SOURCES: { slug: string; title: string; notes: string; linkTo: string[] }[] = [
  {
    slug: 'dermateologia',
    title: 'Atlante DermaTEOlogia',
    notes: 'Indicato nel capitolato iniziale. Completare ente, anno, URL e data di verifica.',
    linkTo: ['derma', 'derma.dermoscopia'],
  },
];

/** Catalogo: discipline v1 (più una nuova) innestabili sotto un'area del percorso. */
export interface CatalogEntry {
  slug: string;
  area: 'B' | 'E';
  /** Solo per voci non presenti nel curriculum v1. */
  title?: string;
}

export const CATALOG: CatalogEntry[] = [
  { slug: 'pocus.polmone', area: 'B' },
  { slug: 'pocus.accessi', area: 'B' },
  { slug: 'cat.eco-msk', area: 'B', title: 'Ecografia muscoloscheletrica' },
  { slug: 'farmaco', area: 'E' },
  { slug: 'cardio', area: 'E' },
  { slug: 'nefro', area: 'E' },
  { slug: 'endo', area: 'E' },
  { slug: 'derma', area: 'E' },
  { slug: 'pneumo', area: 'E' },
  { slug: 'infetti', area: 'E' },
  { slug: 'interna', area: 'E' },
  { slug: 'neuro', area: 'E' },
  { slug: 'mentale', area: 'E' },
  { slug: 'emato', area: 'E' },
  { slug: 'gastro', area: 'E' },
  { slug: 'reuma', area: 'E' },
  { slug: 'territorio', area: 'E' },
];

export function findV1(slug: string, list: V1Node[] = V1_CURRICULUM): V1Node | undefined {
  for (const n of list) {
    if (n.slug === slug) return n;
    const hit = n.children && findV1(slug, n.children);
    if (hit) return hit;
  }
  return undefined;
}
