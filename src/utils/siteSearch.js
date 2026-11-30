/** Matching and section index for the global search. */
import { NAV_GROUPS, ADMIN_ITEMS, ADMIN_ONLY_ITEMS, canSeeReq } from '../config/navigation';
import { LABELS } from './constants';

// Words people may type that do not appear in the menu label.
const KEYWORDS = {
  '/': 'home inizio dashboard',
  '/roster': 'piloti squadra membri driver',
  '/joinus': 'candidatura iscrizione entrare nel team',
  '/media-kit': 'logo sponsor presentazione stampa',
  '/overview': 'riepilogo dashboard',
  '/calendar': 'date appuntamenti eventi programma sessioni',
  '/race': 'gare gara prossima iscrizioni rsvp',
  '/results': 'risultati classifiche arrivi podi',
  '/championships': 'campionati classifica punti stagione',
  '/endurance': 'equipaggi stint durata audizioni',
  '/reclami': 'incidenti segnalazione penalita commissari',
  '/ue144': 'ultimate endurance 144 regolamento',
  '/laps': 'best lap tempi giro record circuito',
  '/compare': 'sfida confronto statistiche',
  '/records': 'record tempi migliori',
  '/academy': 'punti merito classifica elo safety',
  '/pace-analysis': 'passo telemetria costanza',
  '/training': 'allenamento coaching',
  '/recap': 'riepilogo stagione',
  '/team-sessions': 'allenamenti prove sessioni',
  '/reports': 'report gara resoconto',
  '/setup': 'assetto vettura file',
  '/consenso': 'privacy nome cognome foto autorizzazione',
  '/pitwall': 'muretto strategia box',
  '/pitwall-live': 'muretto remoto strategia live',
  '/carburante-energia': 'benzina consumi fuel energia',
  '/admin/consents': 'privacy autorizzazioni',
  '/admin/treasury': 'soldi entrate uscite quote pagamenti',
  '/admin/candidates': 'iscrizioni nuovi piloti',
  '/admin/posters': 'locandine immagini gara',
  '/admin/messenger': 'discord notifiche comunicazioni',
  '/privacy': 'dati personali trattamento gdpr',
  '/terms': 'condizioni servizio',
};

/** Pages the current visitor can open, with the same rules as the sidebar. */
export function visibleSections(auth) {
  const { isAuthenticated, isStaff, isAdmin, canMessage, driver } = auth;
  const out = [{ to: '/', label: LABELS.nav_landing, group: '' }];
  if (isAuthenticated && driver?.driver_id) {
    out.push({ to: `/roster/${driver.driver_id}`, label: 'Il mio profilo', group: '' });
  }
  NAV_GROUPS.filter(g => canSeeReq(g.req, auth)).forEach(g => {
    g.items.filter(i => canSeeReq(i.req, auth)).forEach(i => {
      out.push({ to: i.to, label: i.label, group: g.label });
    });
  });
  if (isStaff) {
    [...ADMIN_ITEMS, ...(isAdmin ? ADMIN_ONLY_ITEMS : [])]
      .forEach(i => out.push({ to: i.to, label: i.label, group: 'Admin' }));
  } else if (canMessage) {
    out.push({ to: '/admin/messenger', label: 'Messaggi Discord', group: 'Comunicazione' });
  }
  out.push({ to: '/privacy', label: 'Privacy & Dati', group: '' });
  out.push({ to: '/terms', label: 'Termini di Servizio', group: '' });
  return out.map(s => ({ ...s, keywords: KEYWORDS[s.to] || '' }));
}

/** Lowercase, accents removed. */
export function normalize(text) {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Items matching every word of the query, best first: label prefix, then word
 * prefix, then anywhere in the label, then extra text. Ties keep input order.
 * Items need `label`; `keywords` is optional extra searchable text.
 */
export function searchItems(items, query) {
  const q = normalize(query).trim();
  if (!q) return [];
  const words = q.split(/\s+/);
  const scored = [];
  items.forEach((item, index) => {
    const label = normalize(item.label);
    const all = `${label} ${normalize(item.keywords)}`;
    if (!words.every(w => all.includes(w))) return;
    const score = label.startsWith(q) ? 0
      : ` ${label}`.includes(` ${q}`) ? 1
      : words.every(w => label.includes(w)) ? 2 : 3;
    scored.push({ item, score, index });
  });
  return scored.sort((a, b) => a.score - b.score || a.index - b.index).map(s => s.item);
}
