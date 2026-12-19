// Race debrief (VSD Lab, step 1): numbers computed from official race
// results only, no AI. Everything is relative to the driver's class in that
// race, so races with different cars, BoP or conditions stay comparable.
//
// Input rows are the shape returned by raceResults.list (race-results-list):
// driver_id is the driver_code ("VSD005"), best_lap_ms <= 0 or null means
// "no valid lap".

const validLap = (ms) => Number.isFinite(ms) && ms > 0;

function classKey(row) {
  return row.car_class || '—';
}

function isRace(row) {
  return String(row.session_type || '').toLowerCase() === 'race';
}

/**
 * Class context for one race: per class, the best lap, the winner's laps and
 * the finishing order (by finish_position, DNS excluded).
 */
function buildClassContext(raceRows) {
  const byClass = {};
  raceRows.forEach((r) => {
    const k = classKey(r);
    if (!byClass[k]) byClass[k] = [];
    byClass[k].push(r);
  });
  const ctx = {};
  Object.entries(byClass).forEach(([k, rows]) => {
    const starters = rows.filter((r) => !r.dns);
    const laps = starters.map((r) => r.best_lap_ms).filter(validLap);
    const totals = starters.map((r) => r.total_laps).filter((n) => Number.isFinite(n) && n > 0);
    const ordered = starters
      .filter((r) => Number.isFinite(r.finish_position) && r.finish_position > 0)
      .sort((a, b) => a.finish_position - b.finish_position);
    ctx[k] = {
      starters: starters.length,
      bestLapMs: laps.length ? Math.min(...laps) : null,
      lapsSorted: [...laps].sort((a, b) => a - b),
      winnerLaps: totals.length ? Math.max(...totals) : null,
      ordered,
    };
  });
  return ctx;
}

/** Best-lap gap to the class best, in percent (null when not computable). */
function paceGapPct(row, classCtx) {
  if (!classCtx || !validLap(row.best_lap_ms) || !validLap(classCtx.bestLapMs)) return null;
  return ((row.best_lap_ms - classCtx.bestLapMs) / classCtx.bestLapMs) * 100;
}

/**
 * Builds the debrief of one race.
 *
 * @param {Array} results  race results of the team (all races or at least
 *                         this race plus the driver's earlier races)
 * @param {string} raceId
 * @returns {{ entries: Array, hasData: boolean }}
 */
export function buildRaceDebrief(results, raceId) {
  const all = (results || []).filter(isRace);
  const raceRows = all.filter((r) => r.race_id === raceId);
  const vsdRows = raceRows.filter((r) => r.is_vsd_driver && r.driver_id && !r.dns);
  if (vsdRows.length === 0) return { entries: [], hasData: false };

  const ctx = buildClassContext(raceRows);
  const current = raceRows[0];

  // Class context of every race, computed once, for the history comparison.
  const rowsByRace = {};
  all.forEach((r) => {
    if (!rowsByRace[r.race_id]) rowsByRace[r.race_id] = [];
    rowsByRace[r.race_id].push(r);
  });
  const ctxCache = {};
  const ctxOf = (id) => {
    if (!ctxCache[id]) ctxCache[id] = buildClassContext(rowsByRace[id] || []);
    return ctxCache[id];
  };

  // Best VSD lap per class, for the teammate comparison.
  const bestVsdByClass = {};
  vsdRows.forEach((r) => {
    if (!validLap(r.best_lap_ms)) return;
    const k = classKey(r);
    if (!validLap(bestVsdByClass[k]) || r.best_lap_ms < bestVsdByClass[k]) bestVsdByClass[k] = r.best_lap_ms;
  });
  const vsdCountByClass = {};
  vsdRows.forEach((r) => { vsdCountByClass[classKey(r)] = (vsdCountByClass[classKey(r)] || 0) + 1; });

  const entries = vsdRows.map((row) => {
    const k = classKey(row);
    const c = ctx[k];
    const classIdx = c.ordered.indexOf(row);
    const gapPct = paceGapPct(row, c);
    const paceRank = validLap(row.best_lap_ms) ? c.lapsSorted.indexOf(row.best_lap_ms) + 1 : null;

    // Same driver, same track and sim, earlier races only.
    const previous = all
      .filter((r) => r.driver_id === row.driver_id
        && r.race_id !== raceId
        && r.track_id && r.track_id === current.track_id
        && r.sim === current.sim
        && String(r.set_date || '') < String(current.set_date || ''))
      .map((r) => paceGapPct(r, ctxOf(r.race_id)[classKey(r)]))
      .filter((v) => v != null);
    const prevAvgPct = previous.length ? previous.reduce((a, b) => a + b, 0) / previous.length : null;

    const teammateGapMs = vsdCountByClass[k] > 1 && validLap(row.best_lap_ms) && validLap(bestVsdByClass[k])
      ? row.best_lap_ms - bestVsdByClass[k]
      : null;

    return {
      resultId: row.result_id,
      driverId: row.driver_id,
      driverNameExternal: row.driver_name_external || '',
      carClass: row.car_class || '',
      classPosition: row.dnf || classIdx < 0 ? null : classIdx + 1,
      classStarters: c.starters,
      dnf: row.dnf === true,
      bestLapMs: validLap(row.best_lap_ms) ? row.best_lap_ms : null,
      gapMs: gapPct == null ? null : row.best_lap_ms - c.bestLapMs,
      gapPct,
      paceRank,
      paceOf: c.lapsSorted.length,
      lapsDown: Number.isFinite(row.total_laps) && Number.isFinite(c.winnerLaps)
        ? Math.max(0, c.winnerLaps - row.total_laps)
        : null,
      teammateGapMs,
      history: { races: previous.length, avgGapPct: prevAvgPct, deltaPct: gapPct != null && prevAvgPct != null ? gapPct - prevAvgPct : null },
    };
  });

  entries.sort((a, b) => a.carClass.localeCompare(b.carClass)
    || (a.classPosition ?? 999) - (b.classPosition ?? 999));
  return { entries, hasData: true };
}
