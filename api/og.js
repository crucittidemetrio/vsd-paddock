// Edge Function: injects route-specific Open Graph / Twitter Card tags into the
// static index.html, so shared links get a correct preview on Discord,
// Facebook, WhatsApp and similar.
//
// Why: crawlers only read the initial HTML and do not run JavaScript. The
// static tags in index.html remain the fallback for every other route. Only the
// routes rewritten to this function in vercel.json are affected.
//
// Dynamic previews (race, championship-detail) query a backend only when the
// User-Agent is a known crawler: real visitors get the page with no extra call.
//   - championship-detail: Supabase Edge Function championships-list (public)
//   - race: still the legacy Apps Script backend (not migrated yet)
export const config = { runtime: 'edge' };

const SITE = 'https://vsd-paddock.vercel.app';
const TEAM_SLUG = 'vsd';
const BACKEND_TIMEOUT_MS = 4000;

// Same env vars the Vite frontend uses at build time; Vercel also exposes them
// to Edge Functions at runtime. The anon key is public by design.
const API_URL = process.env.VITE_API_URL;
const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

const BOT_UA_RE =
  /facebookexternalhit|Facebot|Twitterbot|Discordbot|WhatsApp|TelegramBot|LinkedInBot|Slackbot|SkypeUriPreview|Pinterest|redditbot|vkShare|Applebot|Googlebot|W3C_Validator/i;

// Default strings currently found in index.html. Replacement is by exact string
// match: if you change a default there, update it here too.
const DEFAULTS = {
  title: 'VSD Paddock — Virtual Sim Driver | Italian Sim Racing Team',
  ogTwitterTitle: 'Virtual Sim Driver — Italian Sim Racing Team',
  metaDescription:
    'Virtual Sim Driver — team italiano di sim racing endurance. Piloti su Le Mans Ultimate, iRacing e Assetto Corsa Evo. Risultati, classifiche, calendario gare.',
  ogDescription:
    'Team italiano di sim racing endurance. Multi-sim (LMU, iRacing, ACE). Risultati, classifiche, calendario gare.',
  twitterDescription:
    'Team italiano di sim racing endurance. Multi-sim (LMU, iRacing, ACE).',
  ogTwitterImage: `${SITE}/og-image.jpg`,
  ogImageWidth: '1200',
  ogImageHeight: '630',
  ogUrl: `${SITE}/`,
};

const OG_MAP = {
  ue144: {
    title: "Ultimate Endurance 144' — VSD Racing",
    description:
      'Campionato endurance VSD su Le Mans Ultimate, 3 classi, piloti singoli. Stagione 2026 conclusa: classifiche e risultati.',
    image: `${SITE}/ue144.banner.jpg`,
    imageWidth: '1536',
    imageHeight: '1024',
    url: `${SITE}/ue144`,
  },
  'clash-of-classes': {
    title: 'Clash of Classes — GTE vs GT3 | VSD',
    description:
      'VSD Clash of Classes: mini-campionato esibizione GTE vs GT3 su Le Mans Ultimate. Silverstone, Imola e Spa-Francorchamps. Campionato concluso.',
    image: `${SITE}/GTE-vs-GT3-Clash-of-Classes.banner.jpg`,
    imageWidth: '1536',
    imageHeight: '1024',
    url: `${SITE}/clash-of-classes`,
  },
  joinus: {
    title: 'Unisciti a VSD — Virtual Sim Driver',
    description:
      'Cerchiamo piloti motivati per la stagione 2026. Endurance, sprint, multi-sim: scegli la tua categoria.',
    image: `${SITE}/og-image.jpg`,
    imageWidth: '1200',
    imageHeight: '630',
    url: `${SITE}/joinus`,
  },
  championships: {
    title: 'Campionati — VSD Paddock',
    description:
      'Tutti i campionati di Virtual Sim-Driver: classifiche, round e risultati in tempo reale.',
    image: `${SITE}/og-image.jpg`,
    imageWidth: '1200',
    imageHeight: '630',
    url: `${SITE}/championships`,
  },
  roster: {
    title: 'Roster piloti — VSD Paddock',
    description:
      'Tutti i piloti di Virtual Sim-Driver: profili, numero di gara, simulatori attivi.',
    image: `${SITE}/og-image.jpg`,
    imageWidth: '1200',
    imageHeight: '630',
    url: `${SITE}/roster`,
  },
  training: {
    title: 'Allenamento — VSD Paddock',
    description:
      'Riepilogo allenamento per pilota su Le Mans Ultimate, iRacing e Assetto Corsa Evo — giri, gap dal record squadra, readiness pre-gara.',
    image: `${SITE}/og-image.jpg`,
    imageWidth: '1200',
    imageHeight: '630',
    url: `${SITE}/training`,
  },
  records: {
    title: 'Muro dei Record — VSD Paddock',
    description:
      'Il giro più veloce mai registrato dal team, pista per pista, su tutti i simulatori.',
    image: `${SITE}/og-image.jpg`,
    imageWidth: '1200',
    imageHeight: '630',
    url: `${SITE}/records`,
  },
  recap: {
    title: 'Season Recap — VSD Paddock',
    description:
      'Il riepilogo di stagione di ogni pilota VSD: risultati, punti e momenti salienti.',
    image: `${SITE}/og-image.jpg`,
    imageWidth: '1200',
    imageHeight: '630',
    url: `${SITE}/recap`,
  },
};

// Legacy Apps Script protocol (text/plain body avoids a CORS preflight).
// token: null means anonymous context, enough for races.get.
async function fetchLegacy_(action, payload) {
  if (!API_URL) return null;
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ action, token: null, payload: payload || {} }),
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    });
    const json = await res.json();
    return json && json.ok ? json.data : null;
  } catch {
    return null;
  }
}

async function fetchChampionships_() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return [];
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/championships-list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ team_slug: TEAM_SLUG }),
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
    });
    const json = await res.json();
    return (json && json.ok && json.data && json.data.championships) || [];
  } catch {
    return [];
  }
}

function championshipDescription_(champ) {
  const label = ['Campionato', champ.sim, champ.season && `stagione ${champ.season}`]
    .filter(Boolean)
    .join(' ');
  if (champ.status === 'completed') return `${label} concluso. Classifiche finali, round e risultati su VSD Paddock.`;
  if (champ.status === 'cancelled') return `${label} annullato. Dettagli su VSD Paddock.`;
  return `${label} su VSD Paddock. Classifiche, round e risultati.`;
}

async function resolveDynamicOg_(route, id) {
  if (!id) return null;

  if (route === 'race') {
    const data = await fetchLegacy_('races.get', { race_id: id });
    const race = data && data.race;
    if (!race) return null;
    return {
      title: `${race.race_name || 'Gara'} — VSD Paddock`,
      description:
        `Risultati, classifica e best lap${race.round ? ` — Round ${race.round}` : ''} di ` +
        `${race.championship_name || 'questa gara'} su VSD Paddock.`,
      image: race.poster_url || `${SITE}/og-image.jpg`,
      imageWidth: race.poster_url ? null : DEFAULTS.ogImageWidth,
      imageHeight: race.poster_url ? null : DEFAULTS.ogImageHeight,
      url: `${SITE}/race/${encodeURIComponent(id)}`,
    };
  }

  if (route === 'championship-detail') {
    const list = await fetchChampionships_();
    // Some ids contain spaces, which may reach us still percent-encoded.
    const champ = list.find((c) => String(c.id) === id || encodeURIComponent(String(c.id)) === id);
    if (!champ) return null;
    return {
      title: `${champ.name || 'Campionato'} — VSD Paddock`,
      description: championshipDescription_(champ),
      image: champ.banner_url || `${SITE}/og-image.jpg`,
      // Banner sizes vary and are not stored: better no size than a wrong one.
      imageWidth: champ.banner_url ? null : DEFAULTS.ogImageWidth,
      imageHeight: champ.banner_url ? null : DEFAULTS.ogImageHeight,
      url: `${SITE}/championships/${encodeURIComponent(champ.id)}`,
    };
  }

  return null;
}

function escapeHtml_(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Replacer functions keep "$" sequences in the data from being interpreted.
function injectOg_(html, data) {
  const attr = (value) => `content="${escapeHtml_(value)}"`;
  const swap = (source, from, to) => source.replaceAll(from, () => to);

  let out = swap(html, `<title>${DEFAULTS.title}</title>`, `<title>${escapeHtml_(data.title)}</title>`);
  out = swap(out, `content="${DEFAULTS.ogTwitterTitle}"`, attr(data.title));
  out = swap(out, `content="${DEFAULTS.metaDescription}"`, attr(data.description));
  out = swap(out, `content="${DEFAULTS.ogDescription}"`, attr(data.description));
  out = swap(out, `content="${DEFAULTS.twitterDescription}"`, attr(data.description));
  out = swap(out, `content="${DEFAULTS.ogTwitterImage}"`, attr(data.image));

  for (const [prop, fallback, value] of [
    ['og:image:width', DEFAULTS.ogImageWidth, data.imageWidth],
    ['og:image:height', DEFAULTS.ogImageHeight, data.imageHeight],
  ]) {
    const tag = `<meta property="${prop}" content="${fallback}" />`;
    out = swap(out, tag, value ? `<meta property="${prop}" ${attr(value)} />` : '');
  }

  out = swap(out, `<meta property="og:url" content="${DEFAULTS.ogUrl}" />`, `<meta property="og:url" ${attr(data.url)} />`);
  return swap(
    out,
    `<link rel="canonical" href="${DEFAULTS.ogUrl}" />`,
    `<link rel="canonical" href="${escapeHtml_(data.url)}" />`
  );
}

export default async function handler(request) {
  const url = new URL(request.url);
  const route = url.searchParams.get('route');
  const id = url.searchParams.get('id');

  let data = Object.hasOwn(OG_MAP, route) ? OG_MAP[route] : null;

  if (!data && id && (route === 'race' || route === 'championship-detail')) {
    const ua = request.headers.get('user-agent') || '';
    if (BOT_UA_RE.test(ua)) {
      data = await resolveDynamicOg_(route, id);
    }
  }

  const htmlRes = await fetch(new URL('/index.html', url.origin));
  let html = await htmlRes.text();

  if (data) html = injectOg_(html, data);

  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}
