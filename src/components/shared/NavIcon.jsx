// Icone di navigazione a tratto (stile brochure Paddock, 19/12/2026).
// Sostituiscono i simboli testuali (⌂ ▦ ◈ ♛ …) nel menu laterale e nella
// barra in basso. Si sceglie l'icona dall'indirizzo della voce (`to`), così
// config/navigation.js e la ricerca globale restano invariati; se un
// indirizzo non ha icona si ricade sul vecchio simbolo (`glyph`).
// Colore = currentColor: valgono gli accenti per sezione già in Sidebar.css.

const P = {
  home: <><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.5 4.5-7 8-7s7 2.5 8 7" /></>,
  users: <><circle cx="8.5" cy="8.5" r="3.2" /><circle cx="16.5" cy="9.5" r="2.7" /><path d="M2.5 20c.8-3.8 3.4-5.8 6-5.8s5.2 2 6 5.8" /><path d="M15 14.6c2.8-.4 5.4 1.3 6.5 5.4" /></>,
  userPlus: <><circle cx="10" cy="8" r="3.6" /><path d="M3 20c.9-4 3.8-6.2 7-6.2s6.1 2.2 7 6.2" /><path d="M19 7v6M16 10h6" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="9" cy="9.5" r="1.8" /><path d="m4 18 5.5-5.5 4 4 2.5-2.5L20 18" /></>,
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M3 10h18M8 3v4M16 3v4" /><path d="M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2" /></>,
  flag: <><path d="M5 21V4" /><path d="M5 4h12l-2.5 4L17 12H5" /></>,
  checkered: <><path d="M5 21V4" /><path d="M5 4h14v9H5" /><path d="M9.7 4v9M14.3 4v9M5 8.5h14" /></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1.2" /><circle cx="4.5" cy="12" r="1.2" /><circle cx="4.5" cy="18" r="1.2" /></>,
  trophy: <><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5" /><path d="M12 14v3.5M8 21h8M9.5 17.5h5V21h-5z" /></>,
  hourglass: <><path d="M6 3h12M6 21h12" /><path d="M7 3c0 5 10 5 10 9s-10 4-10 9" /><path d="M17 3c0 5-10 5-10 9s10 4 10 9" /></>,
  alert: <><path d="M12 3 2.5 20h19z" /><path d="M12 10v4.5" /><circle cx="12" cy="17.3" r=".6" fill="currentColor" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z" /></>,
  swords: <><path d="m4 4 9 9M4 4h4M4 4v4" /><path d="m20 4-9 9M20 4h-4M20 4v4" /><path d="m7 14 3 3M14 17l3-3M5.5 18.5 8 16M18.5 18.5 16 16" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /></>,
  stopwatch: <><circle cx="12" cy="13.5" r="7.5" /><path d="M12 13.5V9.5M12 13.5l3 2M10 3h4M12 3v2.5M18.5 6.5 20 5" /></>,
  scale: <><path d="M12 4v16M7 20h10M5 7h14" /><path d="m5 7-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z" /></>,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  medal: <><path d="M8 3h8l-2 6h-4z" /><circle cx="12" cy="15" r="5.5" /><path d="m12 12.3.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z" /></>,
  chart: <><path d="M3 20h18" /><rect x="5" y="12" width="3" height="6" rx=".8" /><rect x="10.5" y="8" width="3" height="10" rx=".8" /><rect x="16" y="4" width="3" height="14" rx=".8" /></>,
  trend: <><path d="M3 20h18" /><path d="m4 15 5-5 4 3 7-7" /><path d="M15 6h5v5" /></>,
  dumbbell: <><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" /></>,
  spark: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" /></>,
  headset: <><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="13.5" width="4" height="6" rx="1.5" /><rect x="17" y="13.5" width="4" height="6" rx="1.5" /><path d="M19 19.5c0 1.2-2 2-5 2" /></>,
  file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" /></>,
  pen: <><path d="m4 20 1-4L16 5l3 3L8 19z" /><path d="m14 7 3 3" /></>,
  monitor: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /><path d="m6 12 3-3 3 2 4-4" /></>,
  signal: <><circle cx="12" cy="12" r="1.6" fill="currentColor" /><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" /></>,
  fuel: <><rect x="4" y="4" width="10" height="17" rx="1.5" /><path d="M4 10h10M14 8l3.5 3v6.5a1.5 1.5 0 0 0 3 0V8L18 5.5" /></>,
  hammer: <><path d="m14 4 6 6-2.5 2.5-6-6z" /><path d="m12.5 8.5-8.5 8.5 3 3 8.5-8.5" /></>,
  checkClock: <><circle cx="11" cy="12" r="8" /><path d="M11 8v4l2.5 1.5" /><path d="m16.5 19 2 2 3.5-4" /></>,
  upload: <><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4" /></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" /><path d="M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16" /><path d="M20 20v-4h-4" /></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M3 12.5h18" /></>,
  diamond: <><path d="M6 4h12l3 5-9 11L3 9z" /><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 7 8.5-7" /></>,
  megaphone: <><path d="M3 10v4h3l9 5V5L6 10z" /><path d="M6 14l1.5 5h2.5L9 15M18.5 9a4 4 0 0 1 0 6" /></>,
  shield: <><path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" /><path d="m8.8 12 2.2 2.2 4.2-4.4" /></>,
  log: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  euro: <><path d="M17.5 6.5A7 7 0 1 0 17.5 17.5" /><path d="M4 10.5h9M4 13.5h9" /></>,
  dashboard: <><rect x="3" y="3.5" width="18" height="17" rx="2.5" /><path d="M3 9h18M9 9v11.5" /></>,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  next: <><circle cx="12" cy="12" r="9" /><path d="m10 8 4.5 4-4.5 4" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /><circle cx="12" cy="15.5" r="1.3" fill="currentColor" /></>,
  menu: <path d="M4 6.5h16M4 12h16M4 17.5h16" />,
  pulse: <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />,
};

const BY_ROUTE = {
  '/': 'home',
  '/roster': 'users',
  '/albo-oro': 'medal',
  '/joinus': 'userPlus',
  '/media-kit': 'image',
  '/overview': 'grid',
  '/calendar': 'calendar',
  '/race': 'checkered',
  '/results': 'list',
  '/championships': 'trophy',
  '/endurance': 'hourglass',
  '/reclami': 'alert',
  '/ue144': 'flag',
  '/era-season-3': 'globe',
  '/clash-of-classes': 'swords',
  '/aci-lmgt3-challenge': 'target',
  '/laps': 'stopwatch',
  '/compare': 'scale',
  '/records': 'star',
  '/academy': 'medal',
  '/pace-analysis': 'trend',
  '/analisi': 'trend',
  '/training': 'dumbbell',
  '/recap': 'spark',
  '/team-sessions': 'headset',
  '/reports': 'file',
  '/setup': 'gear',
  '/consenso': 'pen',
  '/pitwall': 'monitor',
  '/pitwall-live': 'signal',
  '/carburante-energia': 'fuel',
  '/admin': 'hammer',
  '/admin/best-laps': 'checkClock',
  '/admin/races': 'flag',
  '/admin/team-dashboard': 'dashboard',
  '/admin/import-results': 'upload',
  '/admin/import-lap-data': 'trend',
  '/admin/import-standings': 'trophy',
  '/admin/championships': 'trophy',
  '/admin/garage61-sync': 'refresh',
  '/admin/posters': 'image',
  '/admin/endurance': 'hourglass',
  '/admin/clash-results': 'swords',
  '/admin/candidates': 'briefcase',
  '/admin/sponsors': 'diamond',
  '/admin/incidents': 'alert',
  '/admin/messenger': 'mail',
  '/admin/social-manager': 'megaphone',
  '/admin/consents': 'shield',
  '/admin/audit-log': 'log',
  '/admin/treasury': 'euro',
  '/admin/usage': 'chart',
  '/admin/health': 'pulse',
};

/** Icona per una voce di menu. `name` forza un'icona; altrimenti si usa `to`. */
export default function NavIcon({ to, name, glyph, size = 18 }) {
  let key = name || BY_ROUTE[to];
  if (!key && to?.startsWith('/roster/')) key = 'user';
  if (!key && to?.startsWith('/championships/')) key = 'trophy';
  const paths = key && P[key];
  if (!paths) return glyph ?? null;
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false" style={{ display: 'block', margin: '0 auto' }}
    >
      {paths}
    </svg>
  );
}
