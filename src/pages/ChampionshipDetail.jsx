import { publicName } from '../utils/driverName';
import { useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import SimpleMarkdown from '../components/shared/SimpleMarkdown';
import { useChampionshipStandings, useChampionshipProgression } from '../hooks/useChampionshipStandings';
import { lastRoundDeltas } from '../utils/standingsPositions';
import { useDrivers } from '../hooks/useRoster';
import { useAuth } from '../hooks/useAuth';
import Avatar from '../components/shared/Avatar';
import SimBadge from '../components/shared/SimBadge';
import EmptyState from '../components/shared/EmptyState';
import { useConsentedDriverPhoto } from '../hooks/useConsent';
import PointsProgressionChart from '../components/championship/PointsProgressionChart';
import { formatDate } from '../utils/format';
import { api } from '../api/client';
import { usePageMeta } from '../hooks/usePageMeta';
import AdjMark from '../components/shared/AdjMark';
import DsqMark from '../components/shared/DsqMark';
import { findDsq } from '../utils/dsq';
import { classLabel, defaultClass, categoryName, isServerSplit, mergeServerClasses } from '../utils/standingsClasses';
import styles from './ChampionshipDetail.module.css';

// Stato gara nella griglia Round (prima mostrava i valori grezzi del DB:
// "completed", "scheduled").
const RACE_STATUS_LABEL = {
  scheduled: 'In programma',
  completed: 'Disputata',
  live: 'In corso',
  in_progress: 'In corso',
  cancelled: 'Annullata',
};

// has_results arriva da standings-by-championship: false = gara chiusa ma
// risultati non ancora importati (classifica incompleta per quel round).
function raceStatusLabel(r) {
  if (r.status === 'completed' && r.has_results === false) return 'Disputata · risultati in attesa';
  return RACE_STATUS_LABEL[r.status] || r.status;
}

const STATUS_LABEL = {
  active: 'In corso',
  upcoming: 'Prossimamente',
  completed: 'Completato',
  draft: 'Bozza',
};

export default function ChampionshipDetail() {
  const { championshipId } = useParams();
  const { data, isLoading, error, refetch } = useChampionshipStandings(championshipId);
  const { data: drivers } = useDrivers();
  const { isStaff, driver: currentDriver } = useAuth();

  const [selectedClass, setSelectedClass] = useState(null);
  // Split-server championships only: one table per server, or one per category.
  const [unified, setUnified] = useState(false);

  const champMeta = data?.championship;
  usePageMeta(champMeta ? {
    title: `${champMeta.name} — VSD Paddock`,
    description: `Classifica, round e risultati di ${champMeta.name}${champMeta.season ? ` (${champMeta.season})` : ''} — Virtual Sim-Driver.`,
  } : {});

  const driverMap = useMemo(() => {
    const m = {};
    (drivers || []).forEach(d => { m[d.driver_id] = d; });
    return m;
  }, [drivers]);

  const split = useMemo(() => isServerSplit(data?.classes), [data]);
  const showUnified = split && unified;
  const viewClasses = useMemo(
    () => (showUnified ? mergeServerClasses(data?.classes) : data?.classes || []),
    [data, showUnified],
  );

  // The user's pick wins (the category is kept when switching view); otherwise
  // the default depends on championship status.
  const activeClass = useMemo(() => {
    if (!viewClasses.length) return null;
    return viewClasses.find(c => c.class_name === selectedClass)
      || (selectedClass && viewClasses.find(c => categoryName(c.class_name) === categoryName(selectedClass)))
      || defaultClass(viewClasses, data.championship?.status === 'completed');
  }, [data, viewClasses, selectedClass]);

  // Variazione di posizione dopo l'ultimo round (▲▼), dai punti
  // cumulativi round per round della classe attiva.
  const { data: progression } = useChampionshipProgression(championshipId, activeClass?.class_name, {
    enabled: Boolean(activeClass?.class_name) && Boolean(data?.points_configured),
  });
  const deltas = useMemo(
    () => lastRoundDeltas(
      progression?.series || [],
      progression?.rounds || [],
      activeClass?.standings || [],
      (r) => r.driver_id || r.driver_name_external || r.display_name,
    ),
    [progression, activeClass],
  );

  if (isLoading) {
    return (
      <div className={styles.container}>
        <div className={styles.skeleton} />
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.container}>
        <div className={styles.errorBox}>
          <h2>Errore</h2>
          <p>{error.message}</p>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { championship, classes, rounds, points_configured } = data;
  // Disqualified/retired entries keep their table position (as on SimGrid),
  // but cannot be champion; neither can a driver with no points.
  // Titles are awarded per server, so the merged view names no champion.
  const champion = !showUnified && activeClass?.standings?.find(
    (s) => s.total_points > 0 && !findDsq(championship, s),
  );

  return (
    <div className={styles.container}>
      {/* HERO BANNER — se banner_url disponibile */}
      {championship.banner_url ? (
        <div className={styles.heroBanner}>
          <img
            src={championship.banner_url}
            alt={championship.name}
            className={styles.heroBannerImg}
          />
          <div className={styles.heroBannerOverlay}>
            <div className={styles.eyebrow}>Campionato</div>
            <h1 className={styles.heroTitle}>{championship.name}</h1>
            <div className={styles.heroMeta}>
              <SimBadge sim={championship.sim} size="sm" />
              <span className={styles.metaItem}>Stagione {championship.season}</span>
              <span className={styles.metaItem}>{STATUS_LABEL[championship.status] || championship.status}</span>
              {championship.format && (
                <span className={styles.metaItem}>{championship.format}</span>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* HEADER standard — nessun banner */
        <header className={styles.header}>
          <div className={styles.eyebrow}>Campionato</div>
          <h1 className={styles.title}>{championship.name}</h1>
          <div className={styles.meta}>
            <SimBadge sim={championship.sim} size="sm" />
            <span className={styles.metaItem}>Stagione {championship.season}</span>
            <span className={styles.metaItem}>{STATUS_LABEL[championship.status] || championship.status}</span>
            {championship.format && (
              <span className={styles.metaItem}>{championship.format}</span>
            )}
          </div>
        </header>
      )}

      {/* Notes are shown with or without the hero banner */}
      {championship.notes && (
        <p className={styles.notes}>{championship.notes}</p>
      )}
      {championship.page_content && (
        <SimpleMarkdown text={championship.page_content} className={styles.pageContent} />
      )}

      {/* Banner se punti non configurati */}
      {!points_configured && rounds.length > 0 && (
        <div className={styles.warningBanner}>
          {data.source === 'computed'
            ? '⚠️ Nessun risultato di gara ancora disputato/importato. La classifica si popolerà automaticamente man mano che le gare vengono giocate e importate.'
            : '⚠️ Punti non configurati nel JSON importato. La classifica usa solo i tie-break (vittorie → podi → miglior piazzamento).'}
        </div>
      )}

      {/* Nessun round */}
      {rounds.length === 0 ? (
        <EmptyState
          icon="∅"
          title="Nessun round di campionato"
          text={isStaff ? (
            <>
              Per popolare la classifica, apri <Link to="/admin/races">Gestione Gare</Link>, inserisci{' '}
              <code>{championshipId}</code> nel campo «Championship ID» di almeno una gara,{' '}
              poi carica i risultati da <Link to="/admin/import-results">Importa risultati</Link>.
            </>
          ) : 'Il calendario e la classifica compariranno quando saranno disponibili le gare.'}
        />
      ) : (
        <>
          {/* CHAMPION CARD (se completed) */}
          {championship.status === 'completed' && champion && (
            <div className={styles.championCard}>
              <div className={styles.championLabel}>🏆 Campione {classLabel(activeClass.class_name)}</div>
              <DriverDisplay
                driver={champion}
                driverInfo={driverMap[champion.driver_id]}
                size={48}
                emphasis
              />
              <div className={styles.championStats}>
                {champion.total_points} pts · {champion.wins} {champion.wins === 1 ? 'vittoria' : 'vittorie'} · {champion.podiums} {champion.podiums === 1 ? 'podio' : 'podi'}
              </div>
            </div>
          )}

          {/* SERVER VIEW SWITCH */}
          {split && (
            <div className={styles.viewSwitch} role="group" aria-label="Vista classifica">
              <button type="button" aria-pressed={!unified} className={!unified ? styles.viewActive : ''} onClick={() => setUnified(false)}>Per server</button>
              <button type="button" aria-pressed={unified} className={unified ? styles.viewActive : ''} onClick={() => setUnified(true)}>Classifica unica</button>
              {showUnified && <span className={styles.viewNote}>Punti ottenuti su griglie separate (Server A e B)</span>}
            </div>
          )}

          {/* CLASS TABS */}
          {viewClasses.length > 1 && (
            <div className={styles.classTabs}>
              {viewClasses.map(c => (
                <button
                  key={c.class_name}
                  onClick={() => setSelectedClass(c.class_name)}
                  className={`${styles.classTab} ${activeClass?.class_name === c.class_name ? styles.classTabActive : ''}`}
                >
                  {classLabel(c.class_name)}
                  <span className={styles.classTabCount}>{c.standings.length}</span>
                </button>
              ))}
            </div>
          )}

          {/* STANDINGS TABLE */}
          {activeClass && (
            <section className={styles.standingsSection}>
              {viewClasses.length === 1 && (
                <h2 className={styles.classHeading}>{classLabel(activeClass.class_name)}</h2>
              )}
              <div className={styles.tableWrap}>
                <table className={styles.standingsTable}>
                  <thead>
                    <tr>
                      <th className={styles.colPos}>#</th>
                      <th>Pilota</th>
                      {showUnified && <th>Server</th>}
                      <th className={styles.num}>Punti</th>
                      <th className={styles.num}>Gare</th>
                      <th className={styles.num}>W</th>
                      <th className={styles.num}>P</th>
                      <th className={styles.num}>Best</th>
                      <th className={styles.num}>DNF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeClass.standings.map(s => {
                      const podium = s.position <= 3;
                      const rowClass = [
                        s.is_vsd ? styles.rowVsd : '',
                        podium ? styles[`podium${s.position}`] : '',
                      ].filter(Boolean).join(' ');
                      return (
                        <tr key={`${s.driver_id || s.driver_name_external}__${s.car_class}`} className={rowClass}>
                          <td className={styles.colPos}>
                            <span className={styles.posBadge}>{s.position}</span>
                            {/* niente ▲▼ per chi non ha ancora risultati: la variazione sarebbe solo rumore */}
                            {s.races_count > 0 && <PosDelta delta={deltas[s.driver_id || s.driver_name_external || s.display_name]} />}
                          </td>
                          <td>
                            <span className={styles.dsqWrap}>
                              <DriverDisplay
                                driver={s}
                                driverInfo={driverMap[s.driver_id]}
                                size={28}
                              />
                              <DsqMark championship={championship} row={s} className={styles.dsqBadge} />
                            </span>
                          </td>
                          {showUnified && <td>{s.server || '—'}</td>}
                          <td className={styles.num}>
                            <strong>{s.total_points}</strong>
                            <AdjMark adjustments={s.points_adjustments} className={styles.adjMark} />
                            {s.dropped_points != null && (
                              <span
                                className={styles.droppedMark}
                                title={`Scarto applicato: -${s.dropped_points} pt dalla gara peggiore, non conteggiati`}
                              >
                                *
                              </span>
                            )}
                          </td>
                          <td className={styles.num}>{s.races_count}</td>
                          <td className={styles.num}>{s.wins || '—'}</td>
                          <td className={styles.num}>{s.podiums || '—'}</td>
                          <td className={styles.num}>{s.best_finish ?? '—'}</td>
                          <td className={styles.num}>{s.dnfs || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ANDAMENTO PUNTI */}
          {activeClass && points_configured && (
            <PointsProgressionChart
              championshipId={championshipId}
              className={activeClass.class_name}
              currentDriverId={currentDriver?.driver_id}
            />
          )}

          {/* SCARTO PEGGIOR RISULTATO (#448) — solo staff */}
          {isStaff && (
            <ScartoPanel
              championshipId={championshipId}
              enabled={!!championship.drop_worst_round}
              onSaved={refetch}
            />
          )}

          {/* AGGIUSTAMENTI PUNTI — solo staff */}
          {isStaff && (
            <AdjustmentsPanel
              key={championshipId}
              championshipId={championshipId}
              adjustments={data.adjustments || NO_ADJUSTMENTS}
              classes={classes}
              rounds={rounds}
              onSaved={refetch}
            />
          )}

          {/* ROUNDS */}
          <section className={styles.roundsSection}>
            <h2 className={styles.classHeading}>Round</h2>
            <RoundsList rounds={rounds} />
          </section>
        </>
      )}
    </div>
  );
}

/**
 * Componente helper per renderizzare il pilota:
 * VSD → avatar + nome + badge + link al profilo
 * Esterno → solo nome
 */
function DriverDisplay({ driver, driverInfo, size = 28, emphasis = false }) {
  const isVsd = driver.is_vsd;
  const photoUrl = useConsentedDriverPhoto(driverInfo?.driver_id);

  if (isVsd && driverInfo) {
    return (
      <Link to={`/roster/${driverInfo.driver_id}`} className={styles.driverLink}>
        <Avatar
          name={publicName(driverInfo)}
          driverId={driverInfo.driver_id}
          size={size}
          photoUrl={photoUrl}
        />
        <span className={emphasis ? styles.driverNameEmphasis : styles.driverName}>
          {publicName(driverInfo)}
        </span>
        <span className={styles.vsdBadge}>VSD</span>
      </Link>
    );
  }

  return (
    <span className={styles.driverExternal}>
      {driver.display_name || driver.driver_name_external || 'Unknown'}
    </span>
  );
}

// ─── ROUNDS LIST (raggruppa Race 1 + Race 2 per round) ───────────────────────

function RoundsList({ rounds }) {
  // Raggruppa per numero round (o race_id se round non definito)
  const grouped = useMemo(() => {
    const map = new Map();
    rounds.forEach(r => {
      const key = r.round != null ? r.round : r.race_id;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    });
    // Ordina le gare dentro ogni gruppo per race_number
    map.forEach(races => races.sort((a, b) => (a.race_number || 1) - (b.race_number || 1)));
    return [...map.entries()];
  }, [rounds]);

  const isMultiRace = rounds.some(r => r.race_number > 1);

  return (
    <div className={styles.roundsList}>
      {grouped.map(([key, races]) => {
        const first = races[0];
        const label = first.round ? `R${first.round}` : first.race_id;
        if (!isMultiRace || races.length === 1) {
          // Layout singola gara (originale)
          return (
            <Link key={key} to={`/race/${first.race_id}`} className={styles.roundCard}>
              <div className={styles.roundNum}>{label}</div>
              <div className={styles.roundInfo}>
                <div className={styles.roundName}>{first.race_name}</div>
                <div className={styles.roundMeta}>{formatDate(first.date)} · {raceStatusLabel(first)}</div>
              </div>
            </Link>
          );
        }
        // Layout multi-gara: card con Race 1 + Race 2
        return (
          <div key={key} className={styles.roundCardMulti}>
            <div className={styles.roundNum}>{label}</div>
            <div className={styles.roundMultiRaces}>
              {races.map(r => (
                <Link key={r.race_id} to={`/race/${r.race_id}`} className={styles.roundSubRace}>
                  <span className={styles.roundSubLabel}>Race {r.race_number}</span>
                  <span className={styles.roundSubName}>{r.race_name}</span>
                  <span className={styles.roundSubMeta}>{formatDate(r.date)} · {raceStatusLabel(r)}</span>
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── ADJUSTMENTS PANEL (staff only) ───────────────────────────────────────────

const EMPTY_FORM = { driver_key: '', car_class: '', race_id: '', delta: '', reason: '' };
// Stable reference: a fresh [] on every render would restart the sync below forever.
const NO_ADJUSTMENTS = [];

/**
 * ScartoPanel (#448) — toggle staff/admin per lo scarto stile SimGrid:
 * quando attivo, standings-by-championship (path computed) esclude
 * dal totale di ogni pilota+classe la gara col punteggio più basso
 * (min. 2 gare non-DNS). Utile per qualunque campionato presente o
 * futuro, ma non applicato di default — va acceso esplicitamente qui.
 */
function ScartoPanel({ championshipId, enabled, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  async function toggle() {
    setSaving(true);
    setMsg('');
    try {
      await api.championships.update({ id: championshipId, drop_worst_round: !enabled });
      setMsg('✓ Salvato');
      onSaved();
    } catch (err) {
      setMsg('❌ ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.adjPanel}>
      <h2 className={styles.adjTitle}>
        🗑️ Scarto peggior risultato <span className={styles.adjBadge}>STAFF</span>
      </h2>
      <div className={styles.scartoRow}>
        <p className={styles.scartoDesc}>
          Come su SimGrid: quando attivo, per ogni pilota la gara col punteggio più basso non conta ai fini del totale in classifica (serve almeno 2 gare corse). Le gare escluse sono segnate con <strong>*</strong> accanto ai punti.
        </p>
        <button
          type="button"
          className={`${styles.scartoBtn} ${enabled ? styles.scartoBtnActive : ''}`}
          onClick={toggle}
          disabled={saving}
        >
          {enabled ? '✓ Scarto attivo — disattiva' : 'Attiva scarto'}
        </button>
      </div>
      {msg && <div className={styles.adjMsg}>{msg}</div>}
    </section>
  );
}

function AdjustmentsPanel({ championshipId, adjustments, classes, rounds, onSaved }) {
  const [list, setList]     = useState(adjustments);
  const [form, setForm]     = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg]       = useState('');

  // Resync during render when a refetch delivers a new list.
  const [source, setSource] = useState(adjustments);
  if (source !== adjustments) {
    setSource(adjustments);
    setList(adjustments);
  }

  // Driver unici dalle standings
  const driverOptions = useMemo(() => {
    const seen = new Set();
    const opts = [];
    classes.forEach(cls => {
      cls.standings.forEach(s => {
        const key = s.driver_id || s.driver_name_external || s.display_name;
        const label = `${s.display_name} (${classLabel(cls.class_name)})`;
        if (!seen.has(key + cls.class_name)) {
          seen.add(key + cls.class_name);
          opts.push({ key, label, car_class: cls.class_name });
        }
      });
    });
    return opts;
  }, [classes]);

  // Nome leggibile per driver_key (driver_code tipo "VSD026" per i piloti
  // VSD, già il nome esterno per gli altri) — solo per la lista attivi
  // sotto, il salvataggio continua a usare driver_key com'è.
  const driverNameByKey = useMemo(() => {
    const map = {};
    driverOptions.forEach(o => { if (!map[o.key]) map[o.key] = o.label.replace(/ \([^)]+\)$/, ''); });
    return map;
  }, [driverOptions]);

  function handleDriverChange(e) {
    const val = e.target.value;
    const opt = driverOptions.find(o => o.key + '__' + o.car_class === val);
    setForm(f => ({ ...f, driver_key: opt?.key || '', car_class: opt?.car_class || '' }));
  }

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.driver_key || !form.car_class || form.delta === '') return;
    const delta = Number(form.delta);
    if (isNaN(delta)) return;
    // Date.now() qui è sicuro: handleAdd gira solo dentro onSubmit (riga
    // ~430), mai durante il render. La regola react-hooks/purity non
    // distingue "chiamato nel corpo del componente durante il render" da
    // "chiamato dentro un event handler definito nel componente" — falso
    // positivo confermato, non una violazione reale.
    const newAdj = {
      // eslint-disable-next-line react-hooks/purity
      id: 'adj_' + Date.now(),
      driver_key: form.driver_key,
      car_class: form.car_class,
      race_id: form.race_id || null,
      delta,
      reason: form.reason || '',
    };
    const updated = [...list, newAdj];
    await save(updated);
    setForm(EMPTY_FORM);
  }

  async function handleRemove(id) {
    const updated = list.filter(a => a.id !== id);
    await save(updated);
  }

  async function save(updated) {
    setSaving(true);
    setMsg('');
    try {
      await api.championships.saveAdjustments({ championship_id: championshipId, adjustments: updated });
      setList(updated);
      setMsg('✓ Salvato');
      onSaved();
    } catch (err) {
      setMsg('❌ ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.adjPanel}>
      <h2 className={styles.adjTitle}>⚙️ Aggiustamenti punti <span className={styles.adjBadge}>STAFF</span></h2>

      {/* Lista aggiustamenti attivi */}
      {list.length > 0 && (
        <div className={styles.adjList}>
          {list.map(a => (
            <div key={a.id} className={styles.adjRow}>
              <span className={styles.adjDelta} style={{ color: a.delta >= 0 ? 'var(--vsd-cyan)' : 'var(--color-danger)' }}>
                {a.delta >= 0 ? '+' : ''}{a.delta}
              </span>
              <span className={styles.adjDriver}>{driverNameByKey[a.driver_key] || a.driver_key}</span>
              <span className={styles.adjClass}>{classLabel(a.car_class)}</span>
              {a.race_id && <span className={styles.adjRound}>{a.race_id}</span>}
              {a.reason && <span className={styles.adjReason}>{a.reason}</span>}
              <button className={styles.adjRemove} onClick={() => handleRemove(a.id)} title="Rimuovi">×</button>
            </div>
          ))}
        </div>
      )}

      {/* Form aggiunta */}
      <form className={styles.adjForm} onSubmit={handleAdd}>
        <select
          className={styles.adjInput}
          value={form.driver_key + '__' + form.car_class}
          onChange={handleDriverChange}
          required
        >
          <option value="__">— Pilota —</option>
          {driverOptions.map(o => (
            <option key={o.key + o.car_class} value={o.key + '__' + o.car_class}>{o.label}</option>
          ))}
        </select>

        <select
          className={styles.adjInput}
          value={form.race_id}
          onChange={e => setForm(f => ({ ...f, race_id: e.target.value }))}
        >
          <option value="">Campionato (totale)</option>
          {rounds.map(r => (
            <option key={r.race_id} value={r.race_id}>
              {r.round ? `R${r.round}` : r.race_id} — {r.race_name}
            </option>
          ))}
        </select>

        <input
          className={styles.adjInput}
          type="number"
          placeholder="Δ punti (es. -5)"
          value={form.delta}
          onChange={e => setForm(f => ({ ...f, delta: e.target.value }))}
          required
        />

        <input
          className={styles.adjInput}
          type="text"
          placeholder="Motivazione (opzionale)"
          value={form.reason}
          onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
        />

        <button className={styles.adjSubmit} type="submit" disabled={saving}>
          {saving ? '…' : '+ Aggiungi'}
        </button>
      </form>

      {msg && <div className={styles.adjMsg}>{msg}</div>}
    </section>
  );
}

function PosDelta({ delta }) {
  if (!delta) return null;
  const up = delta > 0;
  return (
    <span
      className={up ? styles.posDeltaUp : styles.posDeltaDown}
      title={`${up ? 'Guadagnate' : 'Perse'} ${Math.abs(delta)} posizioni nell'ultimo round`}
    >
      {up ? '▲' : '▼'}{Math.abs(delta)}
    </span>
  );
}
