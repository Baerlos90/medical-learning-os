/**
 * Curriculum 2031 (seed v2): le cinque aree degli obiettivi professionali di Zeno, con i pesi iniziali.
 * - Area A organizzata sulle cinque aree del Master eCampus in cure palliative e terapia del dolore.
 * - Area C organizzata sul programma del corso «Tecniche di mesoterapia» (EDI Academy).
 * Gli obiettivi sono bozze formative (cosa saper fare), non contenuti clinici: niente dosi, niente raccomandazioni.
 * Tutto nasce in stato 'draft' ed è modificabile. ID stabili `seed:<slug>`.
 */

export interface SeedNode {
  slug: string;
  title: string;
  description?: string;
  weight?: number;
  timeCritical?: boolean;
  tags?: string[];
  objectives?: string[];
  children?: SeedNode[];
}

export const SEED_VERSION = 2;

const MASTER_NOTE = 'Area del master. Esami online: 30 domande a risposta multipla in 25 minuti.';

const POCUS_LEVELS = [
  "Teoria: anatomia, indicazioni e limiti dell'esame",
  'Interpretazione: riconoscere quadri normali e patologici su immagini',
  'Acquisizione: ottenere immagini adeguate (sonda, finestre, impostazioni)',
  'Esecuzione: esame completo sul paziente, registrato nel logbook',
];

const pocus = (slug: string, title: string, extra: Partial<SeedNode> = {}): SeedNode => ({
  slug,
  title,
  objectives: POCUS_LEVELS,
  ...extra,
});

export const CURRICULUM: SeedNode[] = [
  {
    slug: 'A',
    title: 'Terapia del dolore e cure palliative',
    weight: 30,
    description:
      "**Obiettivo 2031:** competenze avanzate in medicina del dolore e master in cure palliative. Autonomia nei problemi adatti al ruolo del MMG, riconoscendo con precisione i limiti delle proprie competenze.\n\nLe competenze seguono le cinque aree del Master di I livello in Gestione delle cure palliative e della terapia del dolore (eCampus). Gli obiettivi sono una bozza: modificali liberamente.",
    children: [
      {
        slug: 'A.rete',
        title: 'La rete dei servizi',
        tags: ['master'],
        description: MASTER_NOTE,
        children: [
          {
            slug: 'A.domicilio',
            title: 'Cure palliative domiciliari',
            objectives: [
              'Identificare precocemente il paziente con bisogni di cure palliative',
              "Organizzare l'assistenza domiciliare con la rete locale e la famiglia",
            ],
          },
          {
            slug: 'A.invio',
            title: 'Invio allo specialista e rete di cure palliative',
            objectives: [
              'Riconoscere i criteri di invio al terapista del dolore e alla rete di cure palliative',
              "Conoscere l'organizzazione della rete locale di cure palliative e terapia del dolore",
              'Riconoscere i limiti del ruolo del MMG',
            ],
          },
        ],
      },
      {
        slug: 'A.diritti',
        title: 'Diritti e doveri in sanità',
        tags: ['master'],
        description: MASTER_NOTE,
        children: [
          {
            slug: 'A.proporzionalita',
            title: 'Proporzionalità delle cure e pianificazione condivisa',
            objectives: [
              'Valutare la proporzionalità degli interventi diagnostici e terapeutici',
              'Condurre una pianificazione condivisa delle cure',
            ],
          },
          {
            slug: 'A.normativa',
            title: 'Consenso informato, DAT e fine vita: quadro normativo',
            objectives: [
              'Conoscere la legge 219/2017 su consenso informato e disposizioni anticipate di trattamento',
              "Conoscere la legge 38/2010 sull'accesso a cure palliative e terapia del dolore",
            ],
          },
        ],
      },
      {
        slug: 'A.clinica',
        title: 'Valutazione e nozioni cliniche',
        tags: ['master'],
        description: MASTER_NOTE,
        children: [
          {
            slug: 'A.fisiopatologia',
            title: 'Fisiopatologia e classificazione del dolore',
            objectives: [
              'Descrivere le vie della nocicezione e i meccanismi di sensibilizzazione periferica e centrale',
              'Classificare il dolore per meccanismo, durata e sede',
              'Usare scale validate per misurare intensità e impatto del dolore',
            ],
          },
          {
            slug: 'A.meccanismi',
            title: 'Dolore nocicettivo, neuropatico, nociplastico e misto',
            objectives: [
              'Distinguere i quattro tipi di dolore in base a storia ed esame obiettivo',
              'Conoscere gli strumenti di screening del dolore neuropatico',
              "Scegliere l'approccio terapeutico coerente con il meccanismo prevalente",
            ],
          },
          {
            slug: 'A.acuto-cronico',
            title: 'Dolore acuto e cronico',
            objectives: [
              'Riconoscere i fattori di rischio di cronicizzazione del dolore acuto',
              'Impostare obiettivi realistici di funzione e qualità di vita nel dolore cronico',
            ],
          },
          {
            slug: 'A.oncologico',
            title: 'Dolore oncologico e non oncologico',
            objectives: [
              'Valutare il dolore oncologico, compreso il dolore episodico intenso',
              'Riconoscere le differenze di gestione tra dolore oncologico e non oncologico',
            ],
          },
          {
            slug: 'A.sintomi',
            title: 'Controllo dei sintomi',
            objectives: [
              'Gestire dispnea, nausea e vomito, stipsi, delirium e ansia',
              'Conoscere indicazioni e gestione della sedazione palliativa',
            ],
          },
        ],
      },
      {
        slug: 'A.comunicazione',
        title: 'La comunicazione',
        tags: ['master'],
        description: MASTER_NOTE,
        children: [
          {
            slug: 'A.prognosi',
            title: 'Comunicazione di diagnosi e prognosi',
            objectives: [
              'Comunicare diagnosi e prognosi con tecniche strutturate',
              'Gestire le reazioni emotive di paziente e familiari',
            ],
          },
          {
            slug: 'A.fine-vita',
            title: 'Accompagnamento nel fine vita',
            objectives: [
              'Riconoscere gli ultimi giorni di vita e adattare le cure',
              'Sostenere la famiglia, anche nel lutto',
            ],
          },
        ],
      },
      {
        slug: 'A.terapia',
        title: 'La gestione della terapia',
        tags: ['master'],
        description: MASTER_NOTE,
        children: [
          {
            slug: 'A.farmacologia',
            title: 'Farmacologia degli analgesici',
            objectives: [
              "Conoscere meccanismo d'azione, indicazioni e controindicazioni di paracetamolo, FANS, oppioidi e adiuvanti",
              'Riconoscere interazioni ed effetti avversi degli analgesici',
              'Adattare la scelta del farmaco a comorbilità e terapie concomitanti',
            ],
          },
          {
            slug: 'A.oppioidi',
            title: 'Oppioidi: titolazione, conversioni, rotazione, effetti avversi',
            objectives: [
              'Impostare e titolare una terapia con oppioidi',
              'Eseguire conversioni tra oppioidi e vie di somministrazione con tabelle validate',
              'Indicare quando e come eseguire una rotazione degli oppioidi',
              'Prevenire e trattare gli effetti avversi degli oppioidi',
            ],
          },
          {
            slug: 'A.multimodale',
            title: 'Approccio terapeutico multimodale',
            objectives: [
              'Combinare interventi farmacologici e non farmacologici',
              'Conoscere il ruolo delle tecniche interventistiche e quando proporle',
            ],
          },
          {
            slug: 'A.fragili',
            title: "Dolore nell'anziano e nell'insufficienza renale o epatica",
            objectives: [
              'Valutare il dolore nel paziente con deficit cognitivo',
              'Adattare scelta e dosaggio degli analgesici alla funzione renale ed epatica',
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'B',
    title: 'POCUS ed ecografia clinica',
    weight: 25,
    tags: ['ecografia'],
    description:
      "**Obiettivo 2031:** usare il tuo ecografo come estensione dell'esame obiettivo.\n\nOgni competenza ha quattro livelli: teoria, interpretazione, acquisizione delle immagini, esecuzione sul paziente. Superare un quiz non equivale a saper eseguire l'esame.",
    children: [
      {
        slug: 'B.basi',
        title: 'Basi: fisica degli ultrasuoni, sonde e impostazioni',
        objectives: [
          'Conoscere i principi fisici e gli artefatti principali',
          'Scegliere sonda e preset adeguati',
          'Ottimizzare guadagno, profondità e fuoco',
        ],
      },
      pocus('B.tvp', 'Ecografia compressiva per sospetta TVP'),
      pocus('B.fast', 'FAST', { timeCritical: true }),
      pocus('B.aorta', 'Aorta e grandi vasi addominali', { timeCritical: true }),
      pocus('B.rene', 'Rene e vie urinarie (idronefrosi)'),
      pocus('B.addome', 'Ecografia addominale focalizzata'),
      pocus('B.pelvi', 'Pelvi femminile'),
    ],
  },
  {
    slug: 'C',
    title: 'Mesoterapia antalgica',
    weight: 15,
    description:
      "**Obiettivo 2031:** uso appropriato, sicuro e scientificamente fondato della mesoterapia antalgica.\n\nStrutturata sul programma del corso «Tecniche di mesoterapia» (EDI Academy, Milano, 24 gennaio 2027): teoria online prima del corso, pratica in presenza. Il corso tratta anche indicazioni estetiche, fuori dal tuo obiettivo.",
    children: [
      {
        slug: 'C.teoria',
        title: 'Teoria del corso (online, prima della giornata in presenza)',
        children: [
          {
            slug: 'C.attrezzatura',
            title: "Attrezzatura e specialità che usano l'ago",
            objectives: [
              "Conoscere l'attrezzatura necessaria e quella facoltativa",
              'Conoscere come le altre specialità usano tecniche con ago',
            ],
          },
          {
            slug: 'C.farmaci',
            title: 'Farmaci per la mesoterapia antalgica',
            objectives: [
              'Conoscere i farmaci del programma: anestetici locali, vasodilatatori, miorilassanti, FANS, soluzione fisiologica',
              'Conoscere controindicazioni e interazioni di ciascun farmaco',
              'Distinguere uso in scheda tecnica e uso off-label per via intradermica',
            ],
          },
        ],
      },
      {
        slug: 'C.pratica',
        title: 'Pratica del corso (in presenza)',
        children: [
          {
            slug: 'C.preparazione',
            title: 'Preparazione di materiale e paziente',
            objectives: ['Preparare materiale e campo in sicurezza', 'Informare il paziente e raccogliere il consenso'],
          },
          {
            slug: 'C.punti',
            title: 'Scelta di punti e aree di iniezione',
            objectives: ['Scegliere punti e aree di iniezione in base alla diagnosi'],
          },
          {
            slug: 'C.tecniche',
            title: 'Tecniche intraepidermica, intradermica e sottocutanea',
            objectives: [
              'Eseguire la tecnica intraepidermica',
              'Eseguire la tecnica intradermica superficiale e profonda',
              'Eseguire la tecnica sottocutanea',
            ],
          },
          {
            slug: 'C.complicanze',
            title: 'Prevenzione e gestione degli effetti collaterali',
            objectives: ['Conoscere gli effetti avversi locali e sistemici', 'Gestire una reazione avversa in ambulatorio'],
          },
          {
            slug: 'C.prescrizioni',
            title: 'Prescrizioni complementari',
            objectives: ['Integrare la mesoterapia con le altre terapie del dolore'],
          },
        ],
      },
      {
        slug: 'C.fondamenti',
        title: 'Fondamenti clinici',
        children: [
          {
            slug: 'C.anatomia',
            title: 'Anatomia dei distretti trattati',
            objectives: ["Conoscere l'anatomia di superficie dei distretti trattati", 'Riconoscere vasi e nervi da evitare'],
          },
          {
            slug: 'C.semeiotica',
            title: 'Semeiotica muscoloscheletrica',
            objectives: [
              "Eseguire l'esame obiettivo di spalla, ginocchio, caviglia, anca e rachide",
              'Formulare un\'ipotesi sulla struttura responsabile del dolore',
            ],
          },
          {
            slug: 'C.ddx',
            title: 'Diagnosi differenziale del dolore localizzato',
            objectives: [
              'Escludere red flag e cause sistemiche prima di un trattamento locale',
              'Distinguere dolore locale, riferito e neuropatico',
            ],
          },
          {
            slug: 'C.evidenze',
            title: 'Evidenze scientifiche e loro limiti',
            objectives: [
              'Leggere criticamente la meta-analisi del 2021 e il consensus internazionale del 2025',
              'Distinguere le indicazioni supportate da studi da quelle basate su opinioni',
            ],
          },
          {
            slug: 'C.indicazioni',
            title: 'Indicazioni e controindicazioni',
            objectives: ['Selezionare i pazienti candidati', 'Riconoscere controindicazioni assolute e relative'],
          },
          {
            slug: 'C.addestramento',
            title: 'Addestramento supervisionato',
            objectives: ['Completare il corso pratico', 'Registrare ogni procedura con autovalutazione'],
          },
          {
            slug: 'C.esiti',
            title: 'Valutazione degli esiti',
            objectives: [
              'Misurare dolore e funzione prima e dopo il trattamento con scale validate',
              'Registrare esiti ed effetti avversi in modo sistematico',
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'D',
    title: 'IA applicata alla medicina',
    weight: 10,
    description:
      "**Obiettivo 2031:** usare l'intelligenza artificiale nella medicina generale in modo efficace, sicuro e conforme al GDPR, con supervisione umana.",
    children: [
      {
        slug: 'D.llm',
        title: 'Funzionamento e limiti degli LLM',
        objectives: [
          'Spiegare in modo semplice come un LLM genera il testo',
          'Riconoscere i limiti: dati di addestramento, aggiornamento, ragionamento',
        ],
      },
      {
        slug: 'D.prompt',
        title: 'Prompt engineering',
        objectives: [
          'Scrivere prompt con ruolo, contesto, formato ed esempi',
          "Costruire modelli di prompt riutilizzabili per l'ambulatorio",
        ],
      },
      {
        slug: 'D.valutazione',
        title: 'Valutazione critica degli output',
        objectives: ['Verificare un output con le fonti primarie', 'Riconoscere errori di ragionamento e di calcolo'],
      },
      {
        slug: 'D.allucinazioni',
        title: 'Allucinazioni e affidabilità delle fonti',
        objectives: ['Riconoscere citazioni e riferimenti inventati', 'Scegliere strumenti che citano fonti verificabili'],
      },
      {
        slug: 'D.gdpr',
        title: 'GDPR e protezione dei dati sanitari',
        objectives: [
          'Conoscere basi giuridiche e principi del GDPR per i dati sanitari',
          'Anonimizzare un testo clinico prima di usarlo con un servizio cloud',
          "Conoscere gli obblighi dell'AI Act europeo rilevanti per l'uso clinico",
        ],
      },
      {
        slug: 'D.locali',
        title: 'Modelli locali e offline',
        objectives: [
          'Installare ed eseguire un modello locale',
          'Confrontare qualità, velocità e privacy rispetto ai servizi cloud',
        ],
      },
      {
        slug: 'D.automazione',
        title: 'Automazione delle attività amministrative',
        objectives: [
          'Individuare le attività ripetitive automatizzabili',
          'Automatizzare un flusso mantenendo il controllo umano',
        ],
      },
      {
        slug: 'D.documenti',
        title: 'Analisi e sintesi dei documenti',
        objectives: [
          'Riassumere referti e documenti mantenendo le informazioni critiche',
          'Verificare la sintesi rispetto al documento originale',
        ],
      },
      {
        slug: 'D.software',
        title: 'Sviluppo di strumenti software personali',
        objectives: [
          'Progettare uno strumento con requisiti e test',
          'Mantenere i propri strumenti con backup e versioni',
        ],
      },
      {
        slug: 'D.workflow',
        title: "Integrazione dell'IA nel flusso ambulatoriale",
        objectives: [
          "Definire dove l'IA aiuta e dove non va usata",
          "Documentare l'uso dell'IA nelle proprie procedure",
        ],
      },
      {
        slug: 'D.sicurezza',
        title: 'Sicurezza e supervisione umana',
        objectives: [
          'Prevedere sempre una verifica umana sulle decisioni cliniche',
          "Riconoscere il rischio di affidarsi troppo all'automazione",
        ],
      },
    ],
  },
  {
    slug: 'E',
    title: 'Medicina generale',
    weight: 20,
    description:
      "**Obiettivo 2031:** mantenere e migliorare la preparazione generalista mentre approfondisci le altre quattro aree.\n\nPuoi espanderla con le discipline del catalogo (cardiologia, nefrologia, diabetologia…).",
    children: [
      {
        slug: 'E.ragionamento',
        title: 'Ragionamento clinico e diagnosi differenziale',
        objectives: [
          'Usare un metodo strutturato di diagnosi differenziale',
          'Riconoscere i principali bias cognitivi: ancoraggio, chiusura prematura, disponibilità, conferma',
        ],
      },
      {
        slug: 'E.farmacologia',
        title: 'Farmacologia e appropriatezza prescrittiva',
        objectives: [
          'Applicare criteri di appropriatezza e note AIFA',
          'Rivedere periodicamente le terapie (deprescribing)',
          'Adattare i farmaci a funzione renale, gravidanza e interazioni',
        ],
      },
      {
        slug: 'E.semeiotica',
        title: 'Semeiotica',
        objectives: ['Eseguire un esame obiettivo mirato al problema', 'Conoscere valore e limiti dei principali segni clinici'],
      },
      {
        slug: 'E.urgenze',
        title: 'Urgenze e patologie tempo-dipendenti',
        timeCritical: true,
        objectives: [
          'Riconoscere le red flag delle patologie tempo-dipendenti',
          "Gestire i primi minuti di un'urgenza territoriale fino all'arrivo dei soccorsi",
        ],
      },
      {
        slug: 'E.cronicita',
        title: 'Cronicità e multimorbilità',
        objectives: [
          'Impostare il follow-up delle principali malattie croniche',
          'Gestire priorità e conflitti terapeutici nella multimorbilità',
        ],
      },
      {
        slug: 'E.geriatria',
        title: 'Geriatria',
        objectives: [
          'Eseguire una valutazione multidimensionale essenziale',
          'Riconoscere fragilità, rischio di cadute e delirium',
        ],
      },
      {
        slug: 'E.prevenzione',
        title: 'Prevenzione',
        objectives: [
          'Applicare screening e vaccinazioni raccomandati per età e rischio',
          'Stimare il rischio cardiovascolare',
        ],
      },
      {
        slug: 'E.esami',
        title: 'Interpretazione degli esami',
        objectives: [
          'Interpretare gli esami di laboratorio più frequenti nel contesto clinico',
          'Conoscere sensibilità, specificità e valori predittivi dei test che richiedi',
        ],
      },
      {
        slug: 'E.incertezza',
        title: "Gestione dell'incertezza diagnostica",
        objectives: ['Usare la vigile attesa con un safety netting esplicito', "Comunicare l'incertezza al paziente"],
      },
      {
        slug: 'E.invii',
        title: 'Appropriatezza di approfondimenti e invii',
        objectives: [
          'Applicare criteri di appropriatezza e priorità alle richieste',
          'Preparare un invio con quesito chiaro e informazioni essenziali',
        ],
      },
    ],
  },
];

/** prerequisite: from → to (from è prerequisito di to). crosslink: relazione tra aree. */
export const SEED_EDGES: { from: string; to: string; kind: 'prerequisite' | 'crosslink' }[] = [
  { from: 'A.fisiopatologia', to: 'A.meccanismi', kind: 'prerequisite' },
  { from: 'A.meccanismi', to: 'A.multimodale', kind: 'prerequisite' },
  { from: 'A.farmacologia', to: 'A.oppioidi', kind: 'prerequisite' },
  { from: 'A.farmacologia', to: 'A.fragili', kind: 'prerequisite' },
  ...['B.tvp', 'B.fast', 'B.aorta', 'B.rene', 'B.addome', 'B.pelvi'].map((to) => ({ from: 'B.basi', to, kind: 'prerequisite' as const })),
  { from: 'C.anatomia', to: 'C.tecniche', kind: 'prerequisite' },
  { from: 'C.indicazioni', to: 'C.tecniche', kind: 'prerequisite' },
  { from: 'C.preparazione', to: 'C.tecniche', kind: 'prerequisite' },
  { from: 'C.tecniche', to: 'C.addestramento', kind: 'prerequisite' },
  { from: 'C.semeiotica', to: 'C.ddx', kind: 'prerequisite' },
  { from: 'E.semeiotica', to: 'C.semeiotica', kind: 'prerequisite' },
  { from: 'D.llm', to: 'D.prompt', kind: 'prerequisite' },
  { from: 'D.llm', to: 'D.allucinazioni', kind: 'prerequisite' },
  { from: 'E.ragionamento', to: 'E.incertezza', kind: 'prerequisite' },
  { from: 'C.farmaci', to: 'A.farmacologia', kind: 'crosslink' },
  { from: 'C.ddx', to: 'A.meccanismi', kind: 'crosslink' },
  { from: 'C.esiti', to: 'A.fisiopatologia', kind: 'crosslink' },
  { from: 'A.fragili', to: 'E.geriatria', kind: 'crosslink' },
  { from: 'E.farmacologia', to: 'A.farmacologia', kind: 'crosslink' },
  { from: 'D.gdpr', to: 'D.documenti', kind: 'crosslink' },
];

export interface SeedSource {
  slug: string;
  title: string;
  publisher: string;
  year: number;
  url: string;
  page?: string;
  notes: string;
  linkTo: string[];
}

const CHECKED = 'Dati bibliografici controllati il 27/11/2026. Contenuto da leggere e verificare.';

export const SEED_SOURCES: SeedSource[] = [
  {
    slug: 'meso-meta2021',
    title:
      'Safety and efficacy of mesotherapy in musculoskeletal disorders: a systematic review of randomized controlled trials with meta-analysis',
    publisher: 'J Rehabil Med (Faetani et al.)',
    year: 2021,
    url: 'https://doi.org/10.2340/16501977-2817',
    page: '53(4):jrm00182',
    notes: CHECKED,
    linkTo: ['C.evidenze'],
  },
  {
    slug: 'meso-consensus2025',
    title: 'International Consensus Guidelines on the Safe and Evidence-Based Practice of Mesotherapy: A Multidisciplinary Statement',
    publisher: 'J Clin Med (Società Italiana di Mesoterapia e panel internazionale)',
    year: 2025,
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12250733/',
    notes: CHECKED,
    linkTo: ['C.evidenze', 'C.indicazioni'],
  },
  {
    slug: 'corso-meso-edi',
    title: 'Programma del corso «Tecniche di mesoterapia»',
    publisher: 'EDI Academy',
    year: 2027,
    url: 'https://www.ediacademy.it/images/pdf_corsi/Ridulfo_Mesoterapia_MIgen2027.pdf',
    notes: 'Brochure del corso del 24 gennaio 2027 (Milano).',
    linkTo: ['C.teoria', 'C.pratica'],
  },
  {
    slug: 'legge-219-2017',
    title: 'Legge 22 dicembre 2017, n. 219 — Consenso informato e disposizioni anticipate di trattamento',
    publisher: 'Gazzetta Ufficiale',
    year: 2017,
    url: '',
    notes: 'Testo da consultare sulla Gazzetta Ufficiale.',
    linkTo: ['A.normativa'],
  },
  {
    slug: 'legge-38-2010',
    title: "Legge 15 marzo 2010, n. 38 — Accesso alle cure palliative e alla terapia del dolore",
    publisher: 'Gazzetta Ufficiale',
    year: 2010,
    url: '',
    notes: 'Testo da consultare sulla Gazzetta Ufficiale.',
    linkTo: ['A.normativa', 'A.invio'],
  },
];

export interface SeedActivity {
  slug: string;
  title: string;
  kind: 'master' | 'course';
  area: string;
  provider: string;
  startDate: string | null;
  endDate: string | null;
  status: 'planned' | 'ongoing' | 'done';
  url: string;
  notes: string;
}

export const SEED_ACTIVITIES: SeedActivity[] = [
  {
    slug: 'master-cure-palliative',
    title: 'Master di I livello in Gestione delle cure palliative e della terapia del dolore',
    kind: 'master',
    area: 'A',
    provider: 'Università eCampus',
    startDate: null,
    endDate: null,
    status: 'ongoing',
    url: '',
    notes:
      'Durata: 1 anno, più 3 mesi per la tesi. Aree: la rete dei servizi; diritti e doveri in sanità; valutazione e nozioni cliniche; la comunicazione; la gestione della terapia. Esami online il lunedì: 30 domande a risposta multipla in 25 minuti. Poi tirocinio o esame aggiuntivo, e tesi.',
  },
  {
    slug: 'corso-mesoterapia',
    title: 'Tecniche di mesoterapia',
    kind: 'course',
    area: 'C',
    provider: 'EDI Academy, Milano',
    startDate: '2027-01-24',
    endDate: '2027-01-24',
    status: 'planned',
    url: 'https://www.ediacademy.it/images/pdf_corsi/Ridulfo_Mesoterapia_MIgen2027.pdf',
    notes: 'Prima del corso: circa 2 ore di teoria online. In presenza: pratica, anche su preparati anatomici animali.',
  },
];
