// Site navigation, shared by the sidebar and the global search.
import { LABELS } from '../utils/constants';

// ═══════════════════════════════════════════════════════════
// Navigazione riorganizzata (13/10/2026, simulazione approvata da
// Demetrio): gruppi per "cosa vuoi fare" invece di una lista unica da
// 21 voci. Ogni gruppo si apre/chiude, lo stato resta salvato nel
// browser; il gruppo che contiene la pagina aperta si apre da solo.
// Nessun indirizzo cambia: link Discord e preferiti restano validi.
// `req`: undefined = tutti · 'pilot' = pilota VSD+ · 'staff' = staff/admin
// ═══════════════════════════════════════════════════════════
export const NAV_GROUPS = [
  {
    key: 'team', label: 'Il team', defaultOpen: true,
    items: [
      { to: '/roster', label: LABELS.nav_roster, icon: '◢' },
      { to: '/albo-oro', label: "Albo d'oro", icon: '♕' },
      { to: '/joinus', label: 'Unisciti a noi', icon: '⊕' },
      { to: '/media-kit', label: 'Media Kit', icon: '▤' },
    ],
  },
  {
    key: 'gare', label: 'Gare', defaultOpen: true, accent: 'race',
    items: [
      { to: '/overview', label: 'Panoramica', icon: '▣', req: 'pilot' },
      { to: '/calendar', label: 'Calendario', icon: '▦' },
      { to: '/race', label: LABELS.nav_race, icon: '◤' },
      { to: '/results', label: LABELS.nav_results, icon: '☰' },
      { to: '/championships', label: 'Campionati', icon: '♛' },
      { to: '/endurance', label: LABELS.nav_endurance, icon: '◐' },
      { to: '/reclami', label: 'Reclami', icon: '⚠' },
    ],
  },
  {
    key: 'eventi', label: 'Eventi e campionati', accent: 'event',
    items: [
      { to: '/ue144', label: 'UE144', icon: '⚑', cls: 'is-event is-archived', req: 'staff' },
      { to: '/era-season-3', label: 'ERA Season 3', icon: '◭', cls: 'is-external is-archived' },
      { to: '/clash-of-classes', label: 'Clash of Classes', icon: '⚔', cls: 'is-event is-archived', req: 'staff' },
      { to: '/aci-lmgt3-challenge', label: 'ACI LMGT3 Challenge', icon: '♟', cls: 'is-external is-archived', req: 'staff' },
    ],
  },
  {
    key: 'prestazioni', label: 'Prestazioni',
    items: [
      { to: '/laps', label: LABELS.nav_laps, icon: '◈' },
      { to: '/compare', label: 'Confronto piloti', icon: '⚖' },
      { to: '/records', label: 'Muro dei Record', icon: '✪', req: 'pilot' },
      { to: '/academy', label: 'Punti Merito', icon: '◇', req: 'pilot' },
      { to: '/pace-analysis', label: 'Analisi di Passo', icon: '⏱', req: 'pilot' },
      { to: '/training', label: LABELS.nav_training, icon: '◆', req: 'pilot' },
      { to: '/recap', label: 'Season Recap', icon: '✦', req: 'pilot' },
    ],
  },
  {
    key: 'lab', label: 'Lab',
    items: [
      { to: '/lab', label: 'VSD Lab', icon: '⚗' },
    ],
  },
  {
    key: 'pilota', label: 'Area pilota', req: 'pilot', accent: 'pilot',
    items: [
      { to: '/team-sessions', label: 'Sessioni team', icon: '◔' },
      { to: '/reports', label: LABELS.nav_reports, icon: '◣' },
      { to: '/setup', label: 'Setup', icon: '⚙' },
      { to: '/consenso', label: 'Il mio consenso', icon: '✎' },
    ],
  },
  {
    key: 'strumenti', label: 'Strumenti gara', req: 'pilot', accent: 'tool',
    items: [
      { to: '/pitwall', label: 'Pit Wall', icon: '◉', cls: 'is-tool' },
      { to: '/pitwall-live', label: 'Pit Wall remoto', icon: '◎', cls: 'is-tool' },
      { to: '/carburante-energia', label: 'Carburante/Energia', icon: '⛽', cls: 'is-tool' },
    ],
  },
];

// Ogni voce ha un campo `group` usato SOLO per raggruppare la vista in
// sola lettura (vedi groupAdminItems più sotto) — l'ordine libero via
// drag/frecce (useAdminNavOrder) resta un elenco piatto indipendente,
// non tocchiamo quel meccanismo. Admin Home non ha gruppo: resta sempre
// la prima voce, da sola, come punto d'ingresso.
export const ADMIN_ITEMS = [
  { to: '/admin', label: 'Admin Home', icon: '⚒', group: null },
  { to: '/admin/best-laps', label: 'Validazione Best Laps', icon: '◷', group: 'gare' },
  { to: '/admin/races', label: 'Gestione Gare', icon: '⚑', group: 'gare' },
  { to: '/admin/team-dashboard', label: 'Team Dashboard', icon: '▥', group: 'piloti' },
  { to: '/admin/import-results', label: 'Import Risultati', icon: '▽', group: 'gare' },
  { to: '/admin/import-lap-data', label: 'Import Analisi di Passo', icon: '⏱', group: 'import' },
  { to: '/admin/import-standings', label: 'Import Standings', icon: '♛', group: 'import' },
  { to: '/admin/championships', label: 'Campionati', icon: '♛', group: 'gare' },
  { to: '/admin/garage61-sync', label: 'Sync Garage61', icon: '↻', group: 'import' },
  { to: '/admin/posters', label: 'Race Posters', icon: '▭', group: 'import' },
  { to: '/admin/endurance', label: 'Endurance Admin', icon: '◐', group: 'import' },
  { to: '/admin/clash-results', label: 'Clash of Classes — Risultati', icon: '⚔', group: 'import' },
  { to: '/admin/candidates', label: 'Candidature', icon: '◫', group: 'piloti' },
  { to: '/admin/sponsors', label: 'Sponsor', icon: '◆', group: 'finanze' },
  { to: '/admin/incidents', label: 'Registro incidenti', icon: '⚠', group: 'piloti' },
  { to: '/admin/messenger', label: 'Messaggi Discord', icon: '✉', group: 'contenuti' },
];

// Voci riservate ad admin/Team Principal — sottoinsieme più ristretto
// dell'area Admin (isStaff include anche staff generico, questo no).
export const ADMIN_ONLY_ITEMS = [
  { to: '/admin/social-manager', label: 'Social Manager', icon: '◎', group: 'contenuti' },
  { to: '/admin/consents', label: 'Consensi (staff)', icon: '✎', group: 'sistema' },
  { to: '/admin/audit-log', label: 'Registro di controllo', icon: '☰', group: 'sistema' },
  { to: '/admin/usage', label: "Statistiche d'uso", icon: '▥', group: 'sistema' },
  { to: '/admin/health', label: 'Salute del sistema', icon: '♥', group: 'sistema' },
  { to: '/admin/treasury', label: 'Cassa / rendiconto', icon: '€', group: 'finanze' },
];

/** `req`: undefined = everyone · 'pilot' = VSD pilot or above · 'staff' = staff/admin. */
export function canSeeReq(req, { isVsdPilot, isStaff }) {
  return !req || (req === 'pilot' ? !!isVsdPilot : req === 'staff' ? !!isStaff : true);
}
