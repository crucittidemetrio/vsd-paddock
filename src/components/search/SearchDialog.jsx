import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useDrivers } from '../../hooks/useRoster';
import { useRaces } from '../../hooks/useRaces';
import { useChampionships } from '../../hooks/useChampionships';
import { useTracks } from '../../hooks/useLookups';
import { visibleSections, searchItems } from '../../utils/siteSearch';
import { publicName } from '../../utils/driverName';
import { formatTrack } from '../../utils/format';

const MAX_PER_GROUP = 6;

function formatDay(iso) {
  const d = new Date(iso);
  return iso && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Rome' })
    : '';
}

/** Mounted only while open, so data is requested only when someone searches. */
export default function SearchDialog({ onClose }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef(null);

  const driversQ = useDrivers({ includeRemoved: true });
  const racesQ = useRaces();
  const champsQ = useChampionships();
  const { data: tracks } = useTracks();

  const sections = visibleSections(auth);

  const drivers = useMemo(() => (driversQ.data || []).map(d => ({
    to: `/roster/${d.driver_id}`,
    label: publicName(d),
    keywords: [d.display_name, d.race_number ? `#${d.race_number}` : ''].join(' '),
    hint: [d.race_number ? `#${d.race_number}` : '', d.is_ex_vsd ? 'Ex VSD' : ''].filter(Boolean).join(' · '),
  })), [driversQ.data]);

  const championships = useMemo(() => (champsQ.data || []).map(c => ({
    to: `/championships/${c.id}`,
    label: c.name || c.id,
    keywords: `${c.sim || ''} ${c.season || ''}`,
    hint: [c.sim, c.season].filter(Boolean).join(' · '),
  })), [champsQ.data]);

  // Most recent first.
  const races = useMemo(() => [...(racesQ.data || [])]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .map(r => {
      const track = r.track_id ? formatTrack(r.track_id, tracks) : '';
      const day = formatDay(r.date);
      return {
        to: `/race/${encodeURIComponent(r.race_id)}`,
        label: r.race_name || r.race_id,
        keywords: `${track} ${r.sim || ''} ${day}`,
        hint: [day, track, r.status === 'cancelled' ? 'Annullata' : ''].filter(Boolean).join(' · '),
      };
    }), [racesQ.data, tracks]);

  const typed = query.trim().length > 0;
  const groups = (typed
    ? [
      ['Sezioni', searchItems(sections, query)],
      ['Piloti', searchItems(drivers, query)],
      ['Campionati', searchItems(championships, query)],
      ['Gare', searchItems(races, query)],
    ]
    // Nothing typed yet: the whole map of the site.
    : [['Sezioni', sections]]
  )
    .map(([title, items]) => ({
      title,
      total: items.length,
      items: typed ? items.slice(0, MAX_PER_GROUP) : items,
    }))
    .filter(g => g.total > 0);

  const flat = groups.flatMap(g => g.items);
  const current = Math.min(active, Math.max(flat.length - 1, 0));

  const dataQueries = [driversQ, racesQ, champsQ];
  const loading = dataQueries.some(q => q.isLoading);
  const failed = dataQueries.some(q => q.isError);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [current, query]);

  function go(item) {
    onClose();
    navigate(item.to);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!flat.length) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((current + step + flat.length) % flat.length);
    } else if (e.key === 'Enter' && flat[current]) {
      e.preventDefault();
      go(flat[current]);
    } else if (e.key === 'Tab') {
      // Focus stays in the input; results are reached with the arrows.
      e.preventDefault();
    }
  }

  let index = -1;

  // Portal: the top bar's backdrop-filter would otherwise trap position:fixed.
  return createPortal(
    <div className="search-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="search-dialog" role="dialog" aria-modal="true" aria-label="Cerca nel sito" onKeyDown={onKeyDown}>
        <div className="search-input-row">
          <input
            className="search-input"
            type="text"
            autoFocus
            value={query}
            onChange={e => { setQuery(e.target.value); setActive(0); }}
            placeholder="Cerca sezioni, piloti, gare, campionati…"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            aria-activedescendant={flat.length ? `search-opt-${current}` : undefined}
            aria-label="Testo da cercare"
            autoComplete="off"
            spellCheck="false"
          />
          <button type="button" className="search-close" onClick={onClose}>Chiudi</button>
        </div>

        <div className="search-results" id="search-results" role="listbox" ref={listRef}>
          {groups.map(group => (
            <div key={group.title} role="group" aria-label={group.title}>
              <div className="search-group-title">
                {group.title}
                {group.total > group.items.length && ` · primi ${group.items.length} di ${group.total}`}
              </div>
              {group.items.map(item => {
                index += 1;
                const i = index;
                const hint = item.hint ?? item.group;
                return (
                  <div
                    key={item.to}
                    id={`search-opt-${i}`}
                    role="option"
                    aria-selected={i === current}
                    className={`search-option${i === current ? ' is-active' : ''}`}
                    onMouseMove={() => { if (i !== current) setActive(i); }}
                    onClick={() => go(item)}
                  >
                    <span className="search-option-label">{item.label}</span>
                    {hint && <span className="search-option-hint">{hint}</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="search-status" aria-live="polite">
          {failed ? 'Alcuni dati non sono disponibili: i risultati possono essere incompleti.'
            : typed && loading ? 'Caricamento di piloti, gare e campionati…'
            : typed && !flat.length ? `Nessun risultato per «${query.trim()}».`
            : ''}
        </div>
      </div>
    </div>,
    document.body,
  );
}
