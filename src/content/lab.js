// VSD Lab (19/12/2026): content of the public /lab section.
// Static on purpose for Phase 0: articles live here and ship with the
// build. Moving them to Supabase is an open decision (see the VSD Lab
// launch plan); keep this shape so a future table can map 1:1.
//
// Article fields:
//   slug      URL segment, unique, lowercase-with-dashes
//   title     shown in the list and as page title
//   category  one of LAB_CATEGORIES keys
//   summary   one or two sentences for the card
//   date      ISO date of publication (YYYY-MM-DD)
//   status    'published' | 'coming'  ('coming' = listed, not readable)
//   body      SimpleMarkdown text (## / ### headings, - lists, **bold**, [link](https://...))

export const LAB_CATEGORIES = {
  intro: 'Intro',
  strategia: 'Strategia',
  dati: 'Dati',
  gestione: 'Gestione team',
  contenuti: 'Contenuti',
  sviluppo: 'Sviluppo',
};

export const LAB_ARTICLES = [
  {
    slug: 'cos-e-vsd-lab',
    title: "Cos'è VSD Lab e come partecipare",
    category: 'intro',
    summary:
      "Lo spazio in cui VSD usa l'intelligenza artificiale per correre meglio e racconta come lo fa.",
    date: '2026-12-19',
    status: 'published',
    body: `## Cos'è

VSD Lab è la parte di Virtual Sim Driver dedicata agli strumenti di intelligenza artificiale applicati al sim racing: strategia di gara, analisi dei dati, gestione del team, contenuti per i social, sviluppo di piattaforme come questo Paddock.

Ogni contenuto nasce da un problema reale del team. Niente teoria sull'AI in generale: solo cose che usiamo, con i risultati e gli errori.

## Come è organizzato

- **Qui nel Paddock** trovi guide, casi d'uso e il diario di costruzione della piattaforma. Sono pubblici.
- **Nel Discord VSD** si discute: domande, prove, prompt che funzionano, richieste di nuovi strumenti.
- **Nell'area riservata** del Paddock arriveranno gli strumenti che usano i dati del team. Sono solo per i piloti VSD.

## Come partecipare

- Entra nel Discord VSD e prendi il ruolo **Lab** per vedere la categoria dedicata.
- Leggi le guide qui e porta le tue domande nel canale giusto.
- Hai un'idea per uno strumento? Scrivila nelle richieste: si parte da lì.

## Cosa non trovi

Setup, strategie, telemetria e dati personali dei piloti restano riservati e non vengono pubblicati. Il Lab offre guide e discussione, non assistenza personale.`,
  },
  {
    slug: 'come-abbiamo-costruito-il-paddock',
    title: "Come abbiamo costruito il Paddock con l'AI",
    category: 'sviluppo',
    summary: 'Lo stack, le scelte e il ruolo dell\'AI nello sviluppo di questa piattaforma.',
    date: null,
    status: 'coming',
    body: '',
  },
  {
    slug: 'stint-e-carburante-con-ai',
    title: "Pianificare stint e carburante in una gara endurance con l'AI",
    category: 'strategia',
    summary: 'Come preparare la strategia di una gara lunga partendo dai dati che hai.',
    date: null,
    status: 'coming',
    body: '',
  },
  {
    slug: 'dal-risultato-al-post',
    title: 'Dal risultato al post Instagram in 5 minuti',
    category: 'contenuti',
    summary: 'Trasformare i risultati di gara in un contenuto social pronto da pubblicare.',
    date: null,
    status: 'coming',
    body: '',
  },
  {
    slug: 'prompt-per-il-debrief',
    title: '5 prompt per preparare il debrief dopo una gara',
    category: 'dati',
    summary: 'Domande da fare all\'AI per capire dove si è perso tempo.',
    date: null,
    status: 'coming',
    body: '',
  },
];

export function getPublishedArticles() {
  return LAB_ARTICLES
    .filter(a => a.status === 'published')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

export function getComingArticles() {
  return LAB_ARTICLES.filter(a => a.status === 'coming');
}

/** Returns the article only if it is published; drafts and "coming" stay unreachable by URL. */
export function getArticleBySlug(slug) {
  return LAB_ARTICLES.find(a => a.slug === slug && a.status === 'published') || null;
}

/** Formats an ISO date (YYYY-MM-DD) as "19 dic 2026"; noon avoids timezone day shifts. */
export function fmtLabDate(iso) {
  if (!iso) return null;
  const d = new Date(`${iso}T12:00:00`);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}
