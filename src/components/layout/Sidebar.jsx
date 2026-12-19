import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LABELS } from '../../utils/constants';
import { useAuth } from '../../hooks/useAuth';
import { usePendingLapSubmissions } from '../../hooks/useLapSubmissions';
import { useAdminNavOrder } from '../../hooks/useAdminNavOrder';
import { useUpcomingRaces } from '../../hooks/useRaces';
import Logo from '../shared/Logo';
import totalPaintLogo from '../../assets/total-paint-logo.webp';
import NavIcon from '../shared/NavIcon';
import { useChampionships } from '../../hooks/useChampionships';
import { NAV_GROUPS, ADMIN_ITEMS, ADMIN_ONLY_ITEMS, canSeeReq } from '../../config/navigation';
import './Sidebar.css';

const NAV_OPEN_KEY = 'vsd_nav_groups_v1';

function readOpenState() {
  try {
    return JSON.parse(localStorage.getItem(NAV_OPEN_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeOpenState(state) {
  try {
    localStorage.setItem(NAV_OPEN_KEY, JSON.stringify(state));
  } catch {
    /* storage non disponibile: lo stato vale solo per questa visita */
  }
}

function pathMatches(pathname, to) {
  return to === '/' ? pathname === '/' : (pathname === to || pathname.startsWith(to + '/'));
}

const RACE_TIME_FMT = new Intl.DateTimeFormat('it-IT', {
  weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome',
});

function nextRaceOf(data) {
  const list = Array.isArray(data) ? data : (data?.races || []);
  const now = Date.now();
  return list
    .filter(r => r && r.date && new Date(r.date).getTime() > now - 3 * 3600 * 1000 && r.status !== 'cancelled')
    .sort((a, b) => new Date(a.date) - new Date(b.date))[0] || null;
}

// Ordine ed etichette dei sotto-gruppi nella vista Admin non in modifica.
// Un gruppo compare solo se ha almeno una voce visibile per il ruolo
// corrente (es. Contenuti sparisce per staff non-admin, che non vede
// Social Manager né — qui — Messaggi Discord se non ha can_message).
const ADMIN_GROUP_ORDER = ['gare', 'piloti', 'contenuti', 'finanze', 'import', 'sistema'];
const ADMIN_GROUP_LABELS = {
  gare: 'Gare & Risultati',
  piloti: 'Piloti',
  contenuti: 'Contenuti & Comunicazione',
  finanze: 'Finanze',
  import: 'Import e strumenti',
  sistema: 'Sistema',
};

// Divide le voci Admin (già ordinate secondo la preferenza utente) in:
// - home: la voce Admin Home, se presente, resa da sola in cima
// - groups: bucket nell'ordine fisso ADMIN_GROUP_ORDER, ciascuno con le
//   sue voci nell'ordine relativo già stabilito da orderedAdminItems
function groupAdminItems(items) {
  const home = items.find(i => i.group == null) || null;
  const buckets = {};
  items.forEach(item => {
    if (item.group == null) return;
    if (!buckets[item.group]) buckets[item.group] = [];
    buckets[item.group].push(item);
  });
  const groups = ADMIN_GROUP_ORDER
    .filter(key => buckets[key] && buckets[key].length > 0)
    .map(key => ({ key, label: ADMIN_GROUP_LABELS[key], items: buckets[key] }));
  return { home, groups };
}

function renderNavItem(item, onMobileClose, extraClass = '', badgeCount = 0) {
  const tagText = extraClass.includes('is-archived') ? 'inattivo'
    : extraClass.includes('is-soon') ? 'soon'
    : extraClass.includes('is-tool') ? 'live'
    : null;
  return (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.exact}
      onClick={onMobileClose}
      className={({ isActive }) => `nav-item${extraClass ? ' ' + extraClass : ''}${isActive ? ' is-active' : ''}`}
    >
      <span className="nav-icon"><NavIcon to={item.to} glyph={item.icon} /></span>
      <span className="nav-label">{item.label}</span>
      {badgeCount > 0 && <span className="nav-count">{badgeCount}</span>}
      {tagText && (
        <span className={`nav-tag${tagText === 'live' ? ' nav-tag-live' : ''}${tagText === 'inattivo' ? ' nav-tag-archived' : ''}`}>
          {tagText}
        </span>
      )}
    </NavLink>
  );
}

// Riga Admin in modalità riordino: stessa voce di renderNavItem ma con
// frecce su/giù a fianco invece che dentro il link (un <button> non può
// stare dentro un <a>). Il click sulle frecce non deve navigare.
function renderReorderableAdminItem(item, { move, isFirst, isLast, badgeCount = 0 }) {
  return (
    <div key={item.to} className="nav-item-row">
      <span className="nav-item is-admin nav-item-static">
        <span className="nav-icon"><NavIcon to={item.to} glyph={item.icon} /></span>
        <span className="nav-label">{item.label}</span>
        {badgeCount > 0 && <span className="nav-count">{badgeCount}</span>}
      </span>
      <span className="nav-reorder-btns">
        <button
          type="button"
          className="nav-reorder-btn"
          disabled={isFirst}
          onClick={() => move(item.to, 'up')}
          aria-label={`Sposta "${item.label}" su`}
        >
          ▲
        </button>
        <button
          type="button"
          className="nav-reorder-btn"
          disabled={isLast}
          onClick={() => move(item.to, 'down')}
          aria-label={`Sposta "${item.label}" giù`}
        >
          ▼
        </button>
      </span>
    </div>
  );
}

export default function Sidebar({ isMobileOpen = false, onMobileClose = () => {} }) {
  const { isAuthenticated, isVsdPilot, isStaff, isAdmin, canMessage, driver } = useAuth();
  const { pathname } = useLocation();
  const [adminEditMode, setAdminEditMode] = useState(false);
  const [openState, setOpenState] = useState(readOpenState);

  const pendingLapsQuery = usePendingLapSubmissions(isAdmin);
  const pendingLapsCount = pendingLapsQuery.data?.length || 0;

  const upcomingQuery = useUpcomingRaces({ enabled: isAuthenticated });
  const nextRace = nextRaceOf(upcomingQuery.data);

  const effectiveAdminItems = [
    ...ADMIN_ITEMS.map(item => ({
      ...item,
      badgeCount: item.to === '/admin/best-laps' ? pendingLapsCount : 0,
    })),
    ...(isAdmin ? ADMIN_ONLY_ITEMS.map(item => ({ ...item, badgeCount: 0 })) : []),
  ];
  const { items: orderedAdminItems, move, reset, hasCustomOrder } = useAdminNavOrder(effectiveAdminItems);

  const canSee = req => canSeeReq(req, { isVsdPilot, isStaff });

  // Gruppo aperto se: contiene la pagina corrente, oppure scelta salvata,
  // oppure default del gruppo.
  function isOpen(key, defaultOpen, items) {
    if (items && items.some(i => pathMatches(pathname, i.to))) return true;
    return openState[key] ?? !!defaultOpen;
  }
  function toggle(key, current) {
    setOpenState(prev => {
      const next = { ...prev, [key]: !current };
      writeOpenState(next);
      return next;
    });
  }

  function renderGroupHeader(key, label, open, accent, extra = null) {
    return (
      <div className={`nav-group-head${accent ? ' nav-group-' + accent : ''}`}>
        <button
          type="button"
          className="nav-group-toggle"
          aria-expanded={open}
          onClick={() => toggle(key, open)}
        >
          <span className="nav-group-label">{label}</span>
          <span className={`nav-group-chevron${open ? ' is-open' : ''}`} aria-hidden="true">›</span>
        </button>
        {extra}
      </div>
    );
  }

  const adminGrouped = groupAdminItems(orderedAdminItems);
  const adminOpen = isOpen('admin', false, orderedAdminItems);

  // Campionati "in evidenza" (Admin › Campionati › Pagina pubblica): compaiono
  // da soli in Eventi e campionati, senza toccare il codice (19/12/2026).
  const champQuery = useChampionships({});
  const champList = champQuery.data?.championships || champQuery.data || [];
  const featuredItems = (Array.isArray(champList) ? champList : [])
    .filter(c => c.featured && c.status !== 'draft')
    .map(c => ({ to: `/championships/${c.id}`, label: c.name, icon: '♛', cls: c.status === 'completed' ? 'is-event is-archived' : 'is-event' }));

  return (
    <aside className={`sidebar${isMobileOpen ? ' is-mobile-open' : ''}`}>
      <div className="sidebar-brand">
        <Logo size={48} withWordmark />
      </div>

      <nav className="sidebar-nav" aria-label="Navigazione principale">
        {/* In evidenza: sempre visibile, niente gruppo da aprire. */}
        {renderNavItem({ to: '/', label: LABELS.nav_landing, icon: '⌂', exact: true }, onMobileClose)}
        {nextRace && (
          <NavLink
            to={`/race/${encodeURIComponent(nextRace.race_id)}`}
            onClick={onMobileClose}
            className={({ isActive }) => `nav-item nav-item-next${isActive ? ' is-active' : ''}`}
            title={nextRace.race_name || nextRace.title || 'Prossima gara'}
          >
            <span className="nav-icon"><NavIcon name="next" glyph="➤" /></span>
            <span className="nav-label">
              Prossima gara
              <span className="nav-sublabel">{nextRace.race_name || nextRace.title}</span>
            </span>
            <span className="nav-when">{RACE_TIME_FMT.format(new Date(nextRace.date))}</span>
          </NavLink>
        )}
        {isAuthenticated && driver?.driver_id &&
          renderNavItem({ to: `/roster/${driver.driver_id}`, label: 'Il mio profilo', icon: '☺' }, onMobileClose)}

        {NAV_GROUPS.filter(g => canSee(g.req)).map(group => {
          const items = [...(group.key === 'eventi' ? featuredItems : []), ...group.items].filter(i => canSee(i.req));
          if (!items.length) return null;
          const open = isOpen(group.key, group.defaultOpen, items);
          return (
            <div key={group.key} className="nav-group">
              {renderGroupHeader(group.key, group.label, open, group.accent)}
              {open && items.map(item => renderNavItem(item, onMobileClose, `grp-${group.key}${item.cls ? ' ' + item.cls : ''}`))}
            </div>
          );
        })}

        {!isVsdPilot && (
          <NavLink to="/login" onClick={onMobileClose} className="nav-item nav-item-locked">
            <span className="nav-icon"><NavIcon name="lock" glyph="🔒︎" /></span>
            <span className="nav-label">
              Area riservata
              <span className="nav-sublabel">Accedi per statistiche e strumenti</span>
            </span>
          </NavLink>
        )}

        {isStaff && (
          <div className="nav-group">
            {renderGroupHeader('admin', 'Admin', adminOpen || adminEditMode, 'admin', (adminOpen || adminEditMode) && (
              <button
                type="button"
                className={`nav-reorder-toggle${adminEditMode ? ' is-active' : ''}`}
                onClick={() => setAdminEditMode(v => !v)}
                title={adminEditMode ? 'Fine riordino' : 'Riordina le voci Admin'}
              >
                {adminEditMode ? 'Fatto' : 'Riordina'}
              </button>
            ))}
            {adminEditMode && hasCustomOrder && (
              <button type="button" className="nav-reorder-reset" onClick={reset}>
                Ripristina ordine predefinito
              </button>
            )}
            {adminEditMode ? (
              orderedAdminItems.map((item, idx) => renderReorderableAdminItem(item, {
                move,
                isFirst: idx === 0,
                isLast: idx === orderedAdminItems.length - 1,
                badgeCount: item.badgeCount,
              }))
            ) : adminOpen && (
              <>
                {adminGrouped.home && renderNavItem(adminGrouped.home, onMobileClose, 'is-admin', adminGrouped.home.badgeCount)}
                {adminGrouped.groups.map(g => {
                  // Il sotto-gruppo degli strumenti usati di rado parte chiuso.
                  const subKey = 'admin_' + g.key;
                  const subOpen = isOpen(subKey, g.key !== 'import', g.items);
                  return (
                    <div key={g.key}>
                      <button
                        type="button"
                        className="nav-subsection-label nav-subsection-toggle"
                        aria-expanded={subOpen}
                        onClick={() => toggle(subKey, subOpen)}
                      >
                        <span>{g.label}{!subOpen ? ` (${g.items.length})` : ''}</span>
                        <span className={`nav-group-chevron${subOpen ? ' is-open' : ''}`} aria-hidden="true">›</span>
                      </button>
                      {subOpen && g.items.map(item => renderNavItem(item, onMobileClose, 'is-admin', item.badgeCount))}
                    </div>
                  );
                })}
              </>
            )}
            {/* Badge validazioni in attesa visibile anche ad Admin chiuso. */}
            {!adminOpen && !adminEditMode && pendingLapsCount > 0 &&
              renderNavItem({ to: '/admin/best-laps', label: 'Best Laps da validare', icon: '◷' }, onMobileClose, 'is-admin', pendingLapsCount)}
          </div>
        )}

        {!isStaff && canMessage && (
          <div className="nav-group">
            <div className="nav-group-head nav-group-admin"><span className="nav-group-label nav-group-static">Comunicazione</span></div>
            {renderNavItem({ to: '/admin/messenger', label: 'Messaggi Discord', icon: '✉' }, onMobileClose, 'is-admin')}
          </div>
        )}
      </nav>

      <div className="sidebar-footer">
        {isStaff && <div className="staff-badge">STAFF MODE</div>}

        <a
          href="https://www.totalpaint.it"
          target="_blank"
          rel="noopener noreferrer"
          className="sidebar-sponsor"
          title="Total Paint — Sponsor ufficiale VSD"
        >
          <div className="sidebar-sponsor-label">Sponsor</div>
          <div className="sidebar-sponsor-logo">
            <img src={totalPaintLogo} alt="Total Paint" />
          </div>
        </a>
        <NavLink to="/privacy" className="sidebar-privacy-link" onClick={onMobileClose}>
          Privacy &amp; Dati
        </NavLink>
        <NavLink to="/terms" className="sidebar-privacy-link" onClick={onMobileClose}>
          Termini di Servizio
        </NavLink>

        <div className="version">v0.1 · Phase 1</div>
      </div>
    </aside>
  );
}
