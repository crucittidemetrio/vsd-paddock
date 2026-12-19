import { useMemo } from 'react';
import { useRaceResults } from '../../hooks/useRaceResults';
import { buildRaceDebrief } from '../../utils/raceDebrief';
import { publicName } from '../../utils/driverName';
import './RaceDebrief.css';

// VSD Lab step 1: race debrief from official results, no AI.
// Pilot-only (wrap in RequireTier): it reads all team race results.

function fmtGap(ms) {
  if (ms == null) return '—';
  return `+${(ms / 1000).toFixed(3)}s`;
}

function fmtPct(pct, signed = false) {
  if (pct == null) return '—';
  const sign = signed && pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2).replace('.', ',')}%`;
}

function HistoryCell({ history }) {
  if (!history.races) return <span className="rdb-muted">Prima gara qui</span>;
  if (history.deltaPct == null) return <span className="rdb-muted">—</span>;
  // Lower gap to the class best = better. Within ±0.10% counts as unchanged.
  const better = history.deltaPct < -0.1;
  const worse = history.deltaPct > 0.1;
  const label = better ? 'Meglio' : worse ? 'Peggio' : 'In linea';
  return (
    <span
      className={`rdb-trend ${better ? 'rdb-trend--up' : worse ? 'rdb-trend--down' : ''}`}
      title={`Media precedente: ${fmtPct(history.avgGapPct)} dal migliore di classe`}
    >
      {label} <span className="rdb-trend-num">{fmtPct(history.deltaPct, true)}</span>
      <span className="rdb-muted"> · {history.races} {history.races === 1 ? 'gara' : 'gare'}</span>
    </span>
  );
}

export default function RaceDebrief({ raceId, drivers }) {
  // Same query key as the Results page: one fetch of all team race results.
  const { data, isLoading, isError } = useRaceResults({ session_type: 'race' });

  const nameByCode = useMemo(() => {
    const m = {};
    (drivers || []).forEach((d) => {
      const name = publicName(d);
      if (d.driver_id) m[d.driver_id] = name;
      if (d.driver_code) m[d.driver_code] = name;
    });
    return m;
  }, [drivers]);

  const debrief = useMemo(
    () => buildRaceDebrief(data?.results || [], raceId),
    [data, raceId],
  );

  if (isLoading || isError || !debrief.hasData) return null;

  const showClass = new Set(debrief.entries.map((e) => e.carClass)).size > 1;
  const showTeammate = debrief.entries.some((e) => e.teammateGapMs != null);

  return (
    <section className="rd-section rdb">
      <h2 className="rd-section-title">Debrief</h2>
      <p className="rdb-lead">
        Il passo è il miglior giro confrontato con il migliore della classe: rende confrontabili gare
        con auto, BoP e condizioni diverse.
      </p>
      <div className="rd-table-wrap rdb-scroll">
        <table className="rdb-table">
          <thead>
            <tr>
              <th>Pilota</th>
              {showClass && <th>Classe</th>}
              <th>Pos. classe</th>
              <th>Passo</th>
              <th>Giro più veloce</th>
              {showTeammate && <th>Vs compagno</th>}
              <th>Giri persi</th>
              <th>Rispetto alle tue gare qui</th>
            </tr>
          </thead>
          <tbody>
            {debrief.entries.map((e) => (
              <tr key={e.resultId || `${e.driverId}-${e.carClass}`}>
                <td className="rdb-name">{nameByCode[e.driverId] || e.driverNameExternal || e.driverId}</td>
                {showClass && <td>{e.carClass || '—'}</td>}
                <td className="rdb-num">
                  {e.dnf ? <span className="rdb-dnf">DNF</span> : e.classPosition ? `${e.classPosition}° / ${e.classStarters}` : '—'}
                </td>
                <td className="rdb-num">
                  {e.gapPct == null ? '—' : e.gapMs === 0 ? <span className="rdb-best">Migliore</span> : (
                    <>{fmtGap(e.gapMs)} <span className="rdb-muted">({fmtPct(e.gapPct)})</span></>
                  )}
                </td>
                <td className="rdb-num">{e.paceRank ? `${e.paceRank}° su ${e.paceOf}` : '—'}</td>
                {showTeammate && (
                  <td className="rdb-num">
                    {e.teammateGapMs == null ? '—' : e.teammateGapMs === 0 ? <span className="rdb-best">Più veloce VSD</span> : fmtGap(e.teammateGapMs)}
                  </td>
                )}
                <td className="rdb-num">{e.lapsDown == null ? '—' : e.lapsDown === 0 ? 'A pieni giri' : e.lapsDown}</td>
                <td><HistoryCell history={e.history} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
