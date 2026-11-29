import { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useChampionshipStandings } from '../hooks/useChampionshipStandings';
import { useSeason, raceCircuitName, raceDetails, formatRaceDate } from '../hooks/useSeason';
import { useDrivers } from '../hooks/useRoster';
import { usePageMeta } from '../hooks/usePageMeta';
import { SOCIAL_LINKS } from '../utils/constants';
import Avatar from '../components/shared/Avatar';
import { useConsentedDriverPhoto } from '../hooks/useConsent';
import IncidentReportSection from '../components/shared/IncidentReportSection';
import AdjMark from '../components/shared/AdjMark';
import DsqMark from '../components/shared/DsqMark';
import styles from './UE144.module.css';

// SimGrid registration page of each season, keyed by championship id. A new
// season shows "coming soon" until its link is added here.
const SIMGRID_URLS = {
  'chmp-lmu-ultimate-endurance-144-2026': 'https://www.thesimgrid.com/championships/26197',
};

// #351: il vecchio Google Form esterno ("VSD - Modulo reclamo",
// apps-script/Incidents.js) è stato sostituito da un form nativo in-app
// (IncidentReportSection) — decisione esplicita di Demetrio, non un
// porting fedele. Il link esterno resta qui solo come riferimento
// storico, non più usato nel rendering.

const CLASSES = [
  {
    id: 'hypercar',
    label: 'Hypercar',
    sublabel: 'Classe Top',
    icon: '🔴',
    cars: [
      'Ferrari 499P',
      'Toyota GR010 Hybrid',
      'Porsche 963',
      'Peugeot 9X8',
      'Peugeot 9X8 2024',
      'Cadillac V-Series.R',
      'BMW M Hybrid V8',
      'Alpine A424',
      'Lamborghini SC63',
      'Aston Martin Valkyrie LMH',
      'Genesis GMR-001',
    ],
  },
  {
    id: 'lmp2',
    label: 'LMP2',
    sublabel: 'Parità assoluta',
    icon: '🔵',
    cars: ['Oreca 07-Gibson ELMS'],
    note: 'Vettura unica — massima parità di mezzi',
  },
  {
    id: 'lmgt3',
    label: 'LMGT3',
    sublabel: 'Gran Turismo',
    icon: '🟠',
    cars: [
      'Ferrari 296 GT3',
      'Porsche 911 GT3 R',
      'Corvette Z06 GT3.R',
      'Ford Mustang GT3',
      'BMW M4 GT3',
      'McLaren 720S GT3 Evo',
      'Aston Martin Vantage GT3',
      'Mercedes-AMG GT3',
      'Lamborghini Huracán LMGT3 Evo2',
      'Lexus RCF LMGT3',
    ],
    note: '⚠ Lista soggetta ad aggiornamento in base ai DLC disponibili',
    openSeasonNote: true,
  },
];

const POINTS = [
  { pos: 1, pts: 25 }, { pos: 2, pts: 18 }, { pos: 3, pts: 15 },
  { pos: 4, pts: 12 }, { pos: 5, pts: 10 }, { pos: 6, pts: 8 },
  { pos: 7, pts: 6 },  { pos: 8, pts: 4 },  { pos: 9, pts: 2 },
  { pos: 10, pts: 1 },
];

// Il server si attiva alle 20:30 reali per prove/qualifiche, la gara
// parte alle 21:00 reali — fisso per tutti i round (corretto 30/09/2026,
// prima il box mostrava solo "21:00" senza distinguere apertura server
// da partenza gara). time = orologio in-game all'avvio gara (varia per
// round, da regolamento ufficiale — non va confuso con l'ora reale).
// airTemp/trackTemp = temperature di scenario inizio→fine, impostate lato
// server: valori climatici reali per sede/periodo, corretti verso l'alto
// su asfalto/pista (tranne Sebring) per garantire grip e trazione — vedi
// regolamento cap. 8 per il dettaglio.
const SERVER_OPEN_TIME = '20:30';
const RACE_START_TIME = '21:00';

function monthYear(iso) {
  return formatRaceDate(iso, { month: 'short', year: 'numeric' });
}

export default function UE144() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSeason = searchParams.get('season') || '';
  const { championship, races, seasons, roundsTotal } = useSeason('ue144', requestedSeason);
  const championshipId = championship?.id || '';
  const seasonLabel = championship?.season || '';
  // Registration, protests and "join" copy follow the championship status.
  // While data is loading neither flag is set, so nothing flashes on screen.
  const isOpen = ['upcoming', 'active'].includes(championship?.status);
  const isConcluded = championship?.status === 'completed';
  const simgridUrl = SIMGRID_URLS[championshipId] || '';
  const calendar = races.map((r, i) => ({
    round: `R${i + 1}`, circuit: raceCircuitName(r), date: r.date,
    weather: r.weather, details: raceDetails(r), cancelled: r.status === 'cancelled',
  }));
  // A cancelled round stays in the calendar but is not counted once the season is over.
  const heldRaces = isConcluded ? races.filter(r => r.status !== 'cancelled') : races;
  const firstDate = heldRaces[0]?.date;
  const lastDate = heldRaces[heldRaces.length - 1]?.date;

  usePageMeta({
    title: `Ultimate Endurance 144' ${seasonLabel} — ${isOpen ? 'Campionato Le Mans Ultimate Aperto a Tutti' : 'Campionato endurance Le Mans Ultimate'} | VSD`.replace('  ', ' '),
    description: isOpen
      ? `Campionato endurance gratuito su Le Mans Ultimate (LMU):${roundsTotal ? ` ${roundsTotal} round,` : ''} 3 classi (Hypercar, LMP2, LMGT3), gare da 144 minuti a pilota singolo. Aperto a tutti, nessun requisito di membership. Iscriviti su SimGrid.`
      : `Ultimate Endurance 144' ${seasonLabel}, campionato endurance VSD su Le Mans Ultimate: 3 classi, gare da 144 minuti a pilota singolo. Calendario e classifica.`,
  });

  return (
    <div className={styles.page}>

      {/* ════ HERO ════ */}
      <section className={styles.hero}>
        <div className={styles.heroEyebrow}>VSD RACING PRESENTS</div>
        <h1 className={styles.heroTitle}>
          Ultimate Endurance
          <span className={styles.heroTitleAccent}> 144'</span>
        </h1>
        <p className={styles.heroSub}>
          Le Mans Ultimate · Multi-Classe · Pilota Singolo
        </p>
        <div className={styles.heroOpen}>
          {isOpen && <span className={styles.heroBadge}>🌍 Aperto a tutti</span>}
          {isConcluded && <span className={styles.heroBadge}>🏁 Stagione {seasonLabel} conclusa</span>}
          <span className={styles.heroBadge}>👤 Single Driver Only</span>
          {heldRaces.length > 0 && (
            <span className={styles.heroBadge}>
              📅 {heldRaces.length} round{isConcluded ? ' disputati' : ''} · {monthYear(firstDate)}{lastDate && monthYear(lastDate) !== monthYear(firstDate) ? ` – ${monthYear(lastDate)}` : ''}
            </span>
          )}
        </div>
        {seasons.length > 1 && (
          <div className={styles.heroActions}>
            <select
              aria-label="Stagione"
              className={styles.select}
              value={championshipId}
              onChange={e => setSearchParams(e.target.value ? { season: e.target.value } : {})}
            >
              {seasons.map(c => (
                <option key={c.id} value={c.id}>{c.season || c.name}{c.status === 'active' ? ' (in corso)' : ''}</option>
              ))}
            </select>
          </div>
        )}
        <div className={styles.heroActions}>
          {isOpen && (simgridUrl ? (
            <a href={simgridUrl} target="_blank" rel="noopener noreferrer"
              className={`${styles.btn} ${styles.btnPrimary}`}>
              Iscriviti su SimGrid
            </a>
          ) : (
            <span className={`${styles.btn} ${styles.btnDisabled}`}>
              Iscrizioni — prossimamente
            </span>
          ))}
          {isConcluded && (
            <Link to={`/championships/${championshipId}`} className={`${styles.btn} ${styles.btnPrimary}`}>
              🏆 Classifica finale
            </Link>
          )}
          <a
            href="/ue144_regolamento.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.btn} ${styles.btnSecondary}`}
          >
            📄 Regolamento
          </a>
        </div>
      </section>

      {/* ════ CLASSI ════ */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>Classi</div>
        <h2 className={styles.sectionTitle}>Tre classi in pista</h2>
        <div className={styles.classGrid}>
          {CLASSES.map(cls => (
            <div key={cls.id} className={`${styles.classCard} ${styles[`cls_${cls.id}`]}`}>
              <div className={styles.classHeader}>
                <span className={styles.classIcon}>{cls.icon}</span>
                <div>
                  <div className={styles.classLabel}>{cls.label}</div>
                  <div className={styles.classSublabel}>{cls.sublabel}</div>
                </div>
              </div>
              <ul className={styles.carList}>
                {cls.cars.map(car => (
                  <li key={car} className={styles.carItem}>{car}</li>
                ))}
              </ul>
              {cls.note && !(isConcluded && cls.openSeasonNote) && <p className={styles.classNote}>{cls.note}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* ════ FORMATO ════ */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>Formato</div>
        <h2 className={styles.sectionTitle}>Struttura della sessione</h2>
        <div className={styles.formatGrid}>
          <FormatCard label="Practice" value="10'" detail="Open lobby — setup e analisi telemetrica" icon="⏱" />
          <FormatCard label="Qualifiche" value="15'" detail="Sessione privata — time attack puro" icon="🔒" />
          <FormatCard label="Gara" value="144'" detail="Rolling Start · pilota singolo" icon="🏁" accent />
        </div>

        <div className={styles.specGrid}>
          <SpecRow label="Pista" value="Dynamic Track attivo — evoluzione termica Real Road attiva" />
          <SpecRow label="Carburante" value="Virtual Energy Tank attivo" />
          <SpecRow label="Danni" value="100% — per forzare la pulizia di guida" />
          <SpecRow label="Pit stop" value="Non obbligatori — fuel saving e double stint a discrezione del pilota" />
          <SpecRow label="Track Limits" value="Drive-Through automatico LMU — da scontare entro 3 giri dalla notifica" />
          <SpecRow label="Cambio pilota" value="Non consentito — Single Driver Only" />
        </div>
      </section>

      {/* ════ BLUE FLAG ════ */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>Codice Endurance VSD</div>
        <h2 className={styles.sectionTitle}>Precedenza tra classi</h2>
        <div className={styles.blueflagWrap}>
          <div className={styles.blueflagRule}>
            <div className={styles.blueflagTitle}>Gerarchia di precedenza</div>
            <div className={styles.precedenceRow}>
              <span className={`${styles.precedencePill} ${styles.pillHypercar}`}>Hypercar</span>
              <span className={styles.precedenceArrow}>›</span>
              <span className={`${styles.precedencePill} ${styles.pillLmp2}`}>LMP2</span>
              <span className={styles.precedenceArrow}>›</span>
              <span className={`${styles.precedencePill} ${styles.pillLmgt3}`}>LMGT3</span>
            </div>
          </div>
          <p className={styles.blueflagText}>
            Le categorie più lente hanno l'assoluta precedenza di traiettoria.
            Le auto di classe superiore hanno l'onere <strong>esclusivo</strong> di effettuare
            i sorpassi senza creare situazioni di rischio.
          </p>
          <p className={styles.blueflagText}>
            Le LMGT3 e LMP2 in fase di doppiaggio devono mantenere una linea prevedibile.
            I piloti delle classi più veloci devono preparare l'attacco e sorpassare nei
            rettilinei o nelle zone sicure, evitando manovre di dive bomb che
            compromettano l'aerodinamica avversaria.
          </p>
        </div>
      </section>

      {/* ════ CALENDARIO ════ */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>Stagione {seasonLabel}</div>
        <h2 className={styles.sectionTitle}>{isConcluded ? 'Calendario della stagione' : 'Calendario ufficiale'}</h2>
        {isOpen && (
        <p className={styles.calendarNote}>
          Apertura server: <strong>{SERVER_OPEN_TIME} (ora reale)</strong> per prove e
          qualifiche — gara alle <strong>{RACE_START_TIME}</strong>, fisso per tutti i round.
          Il campionato richiederà massima flessibilità sui setup per adattarsi
          all'evoluzione termica del Real Road.
        </p>
        )}
        <div className={styles.calendarGrid}>
          {calendar.map(r => (
            <div key={r.round} className={styles.calendarCard}>
              <div className={styles.calendarRound}>{r.round}</div>
              <div className={styles.calendarCircuit}>
                {r.circuit}
                {r.details.location && !r.circuit.toLowerCase().includes(r.details.location.toLowerCase()) && (
                  <span className={styles.calendarLocation}> · {r.details.location}</span>
                )}
              </div>
              <div className={styles.calendarMeta}>
                <span className={styles.calendarDate}>📅 {formatRaceDate(r.date, { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                {r.cancelled && <span>❌ Round annullato</span>}
                {r.details.game_time && (
                  <span className={styles.calendarTime}>🕐 {r.details.game_time} in-game (server {SERVER_OPEN_TIME}, gara {RACE_START_TIME})</span>
                )}
              </div>
              {(r.weather || r.details.multiplier) && (
                <div className={styles.calendarWeather}>
                  {r.weather && <span className={styles.weatherText}>{r.weather}</span>}
                  {r.details.multiplier && <span className={styles.weatherMult}>{r.details.multiplier}</span>}
                </div>
              )}
              {(r.details.air_temp || r.details.track_temp) && (
                <div className={styles.calendarTemps}>
                  {r.details.air_temp && <span>🌡️ Aria {r.details.air_temp}</span>}
                  {r.details.track_temp && <span>🛣️ Asfalto {r.details.track_temp}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ════ PUNTI ════ */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>Punteggio</div>
        <h2 className={styles.sectionTitle}>Sistema WEC — per classe</h2>
        <div className={styles.pointsWrap}>
          <div className={styles.pointsRow}>
            {POINTS.map(({ pos, pts }) => (
              <div key={pos} className={`${styles.pointsCell} ${pos <= 3 ? styles.pointsPodium : ''}`}>
                <div className={styles.pointsPos}>P{pos}</div>
                <div className={styles.pointsPts}>{pts}</div>
              </div>
            ))}
          </div>
          <div className={styles.bonusRow}>
            <span className={styles.bonusBadge}>+1 pt Giro Più Veloce (top-10 di classe)</span>
          </div>
        </div>
      </section>

      {/* ════ CLASSIFICA ════ */}
      <StandingsSection championshipId={championshipId} seasonLabel={seasonLabel} isConcluded={isConcluded} />

      {/* ════ PROTESTE ════ */}
      {isOpen && <IncidentReportSection anchorId="proteste" championship={championshipId} />}

      {/* ════ CTA ════ */}
      <section className={styles.cta}>
        <h2 className={styles.ctaTitle}>
          {isConcluded ? `La stagione ${seasonLabel} è conclusa` : 'Pronto a correre?'}
        </h2>
        <p className={styles.ctaText}>
          {isConcluded
            ? 'UE144 potrebbe tornare con una nuova stagione: le eventuali novità saranno annunciate sul Discord VSD.'
            : 'Il campionato è aperto a tutti i piloti su Le Mans Ultimate. Iscrizioni tramite SimGrid — scegli la tua classe e scendi in pista.'}
        </p>
        <div className={styles.ctaActions}>
          {isOpen && (simgridUrl ? (
            <a href={simgridUrl} target="_blank" rel="noopener noreferrer"
              className={`${styles.btn} ${styles.btnPrimary}`}>
              Iscriviti ora
            </a>
          ) : (
            <span className={`${styles.btn} ${styles.btnDisabled}`}>
              Link SimGrid — prossimamente
            </span>
          ))}
          <a href={SOCIAL_LINKS.DISCORD} target="_blank" rel="noopener noreferrer"
            className={styles.btn}>
            Discord VSD
          </a>
          <a href={SOCIAL_LINKS.INSTAGRAM} target="_blank" rel="noopener noreferrer"
            className={styles.btn}>
            Instagram
          </a>
          <a href={SOCIAL_LINKS.FACEBOOK} target="_blank" rel="noopener noreferrer"
            className={styles.btn}>
            Facebook
          </a>
        </div>
      </section>

    </div>
  );
}

// ════ CLASSIFICA ════

const CLASS_META = {
  Hypercar: { icon: '🔴', color: '#ef4444' },
  LMP2:     { icon: '🔵', color: 'var(--vsd-blue)' },
  LMGT3:    { icon: '🟠', color: 'var(--vsd-orange)' },
};

// Imported class names look like "LMGT3 - LMGT3" or "LMP2 ELMS - LMP2".
const classLabel = (name) => String(name).split(' - ').pop();

// A final table opens on the largest class in which somebody scored, so that a
// class without a title is never the first thing shown. Tab order is unchanged.
function defaultClass(classes, isConcluded) {
  if (!isConcluded) return classes[0];
  const scored = classes.filter(c => c.standings.some(s => s.total_points > 0));
  return [...scored].sort((a, b) => b.standings.length - a.standings.length)[0] || classes[0];
}

function StandingsSection({ championshipId, seasonLabel, isConcluded }) {
  const { data, isLoading } = useChampionshipStandings(championshipId);
  const { data: drivers } = useDrivers();
  const [selectedClass, setSelectedClass] = useState(null);

  const driverMap = useMemo(() => {
    const m = {};
    (drivers || []).forEach(d => { m[d.driver_id] = d; });
    return m;
  }, [drivers]);

  const activeClass = useMemo(() => {
    if (!data?.classes?.length) return null;
    return data.classes.find(c => c.class_name === selectedClass)
      || defaultClass(data.classes, isConcluded);
  }, [data, selectedClass, isConcluded]);

  const hasStandings = data?.classes?.length > 0 && data.rounds?.length > 0;

  return (
    <section className={styles.section}>
      <div className={styles.sectionEyebrow}>Stagione {seasonLabel}</div>
      <h2 className={styles.sectionTitle}>{isConcluded ? 'Classifica finale' : 'Classifica'}</h2>

      {/* Official closing statement: champions and any title not awarded. */}
      {isConcluded && data?.championship?.notes && (
        <p className={styles.calendarNote}>{data.championship.notes}</p>
      )}

      {isLoading && (
        <div className={styles.standingsSkeleton}>
          <div className={styles.skeletonBar} />
          <div className={styles.skeletonBar} style={{ width: '80%' }} />
          <div className={styles.skeletonBar} style={{ width: '90%' }} />
        </div>
      )}

      {!isLoading && !hasStandings && (
        <div className={styles.standingsEmpty}>
          <div className={styles.standingsEmptyIcon}>🏁</div>
          <div className={styles.standingsEmptyTitle}>Stagione in arrivo</div>
          <div className={styles.standingsEmptyText}>
            La classifica sarà disponibile dopo il Round 1.
          </div>
        </div>
      )}

      {!isLoading && hasStandings && (
        <>
          {/* Class tabs */}
          {data.classes.length > 1 && (
            <div className={styles.standingsTabs}>
              {data.classes.map(c => {
                const meta = CLASS_META[classLabel(c.class_name)] || {};
                const isActive = activeClass?.class_name === c.class_name;
                return (
                  <button
                    key={c.class_name}
                    onClick={() => setSelectedClass(c.class_name)}
                    className={`${styles.standingsTab} ${isActive ? styles.standingsTabActive : ''}`}
                    style={isActive && meta.color ? { borderBottomColor: meta.color, color: meta.color } : {}}
                  >
                    {meta.icon} {classLabel(c.class_name)}
                    <span className={styles.standingsTabCount}>{c.standings.length}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Table */}
          {activeClass && (
            <div className={styles.standingsTableWrap}>
              <table className={styles.standingsTable}>
                <thead>
                  <tr>
                    <th className={styles.stColPos}>#</th>
                    <th>Pilota</th>
                    <th className={styles.stNum}>Pts</th>
                    <th className={styles.stNum}>Gare</th>
                    <th className={styles.stNum}>W</th>
                    <th className={styles.stNum}>Podi</th>
                    <th className={styles.stNum}>Best</th>
                  </tr>
                </thead>
                <tbody>
                  {activeClass.standings.map(s => {
                    const podium = s.position <= 3;
                    return (
                      <tr
                        key={`${s.driver_id || s.driver_name_external}__${s.car_class}`}
                        className={[
                          s.is_vsd ? styles.stRowVsd : '',
                          podium ? styles[`stPodium${s.position}`] : '',
                        ].filter(Boolean).join(' ')}
                      >
                        <td className={styles.stColPos}>
                          <span className={styles.stPosBadge}>{s.position}</span>
                        </td>
                        <td>
                          <span className={styles.dsqWrap}>
                            <DriverCell driver={s} driverInfo={driverMap[s.driver_id]} />
                            <DsqMark championship={data?.championship} row={s} className={styles.dsqBadge} />
                          </span>
                        </td>
                        <td className={styles.stNum}>
                          <strong>{s.total_points}</strong>
                          <AdjMark adjustments={s.points_adjustments} className={styles.adjMark} />
                        </td>
                        <td className={styles.stNum}>{s.races_count}</td>
                        <td className={styles.stNum}>{s.wins || '—'}</td>
                        <td className={styles.stNum}>{s.podiums || '—'}</td>
                        <td className={styles.stNum}>{s.best_finish ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Link alla pagina completa */}
          <div className={styles.standingsFooter}>
            <Link to={`/championships/${championshipId}`} className={styles.standingsDetailLink}>
              Classifica completa →
            </Link>
          </div>
        </>
      )}
    </section>
  );
}

function DriverCell({ driver, driverInfo }) {
  const photoUrl = useConsentedDriverPhoto(driverInfo?.driver_id);
  if (driver.is_vsd && driverInfo) {
    return (
      <Link to={`/roster/${driverInfo.driver_id}`} className={styles.stDriverLink}>
        <Avatar name={driverInfo.display_name} driverId={driverInfo.driver_id} size={24} photoUrl={photoUrl} />
        <span className={styles.stDriverName}>{driverInfo.display_name}</span>
        <span className={styles.stVsdBadge}>VSD</span>
      </Link>
    );
  }
  return (
    <span className={styles.stDriverExternal}>
      {driver.display_name || driver.driver_name_external || 'Unknown'}
    </span>
  );
}

// ════ HELPER COMPONENTS ════

function FormatCard({ label, value, detail, icon, accent }) {
  return (
    <div className={`${styles.formatCard} ${accent ? styles.formatCardAccent : ''}`}>
      <div className={styles.formatIcon}>{icon}</div>
      <div className={styles.formatLabel}>{label}</div>
      <div className={styles.formatValue}>{value}</div>
      <div className={styles.formatDetail}>{detail}</div>
    </div>
  );
}

function SpecRow({ label, value }) {
  return (
    <div className={styles.specRow}>
      <div className={styles.specLabel}>{label}</div>
      <div className={styles.specValue}>{value}</div>
    </div>
  );
}
