/**
 * Curriculum iniziale: SOLO struttura (titoli, gerarchia, collegamenti suggeriti).
 * Nessun contenuto clinico: tutti i nodi nascono in stato 'draft' e senza descrizione.
 * ID stabili `seed:<slug>` ⇒ seed idempotente e mergeabile.
 */

export interface SeedNode {
  slug: string;
  title: string;
  timeCritical?: boolean;
  tags?: string[];
  children?: SeedNode[];
}

export const SEED_VERSION = 1;

const leaf = (slug: string, title: string, extra: Partial<SeedNode> = {}): SeedNode => ({ slug, title, ...extra });

export const CURRICULUM: SeedNode[] = [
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
export const SEED_EDGES: { from: string; to: string; kind: 'prerequisite' | 'crosslink' }[] = [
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
export const SEED_SOURCES: { slug: string; title: string; notes: string; linkTo: string[] }[] = [
  {
    slug: 'dermateologia',
    title: 'Atlante DermaTEOlogia',
    notes: 'Indicato nel capitolato iniziale. Completare ente, anno, URL e data di verifica.',
    linkTo: ['derma', 'derma.dermoscopia'],
  },
];
