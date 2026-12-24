// Analysis of the stints imported from the VSD Hybrid plugin.

import { median } from './trainingMetrics';
import { isCleanLap } from './stintImport';

// One braking often releases and locks the wheel again: events of the same
// lap closer than this belong to the same braking.
const SAME_BRAKING_M = 80;
// Brakings of different laps closer than this belong to the same corner.
const SAME_ZONE_M = 80;

export const GOALS = {
  locksPerLap: 1,      // brakings with a lock-up, per lap
  gapToBestS: 0.7,     // median clean lap vs best lap
  socLow: 25,
  socHigh: 75,
};

const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const nums = (v) => v.filter((x) => x != null && Number.isFinite(Number(x))).map(Number);
const medianOf = (v) => { // median() rounds to integers (ms): keep decimals here
  const s = nums(v).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
function mode(v) {
  const count = new Map();
  nums(v).forEach((x) => count.set(x, (count.get(x) || 0) + 1));
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Merges consecutive lock-ups into brakings: { lap, axle, m, kmh, brake, s, count }. */
export function lockedBrakings(locks) {
  const sorted = [...(locks || [])].sort((a, b) => a.lap - b.lap || a.m - b.m);
  const out = [];
  for (const l of sorted) {
    const last = out[out.length - 1];
    if (last && last.lap === l.lap && l.m - last.end <= SAME_BRAKING_M) {
      last.end = l.m;
      last.s += l.s || 0;
      last.count += 1;
      if (l.axle !== last.axle) last.axle = 'FR';
    } else {
      out.push({ lap: l.lap, axle: l.axle, m: l.m, end: l.m, kmh: l.kmh, brake: l.brake, s: l.s || 0, count: 1 });
    }
  }
  return out;
}

const completeLaps = (t) => (t?.laps || []).filter((l) => l.complete).length;

/**
 * Lock-ups by track zone for the sessions of one track/car combo.
 * Zones are built on all sessions together, so they can be compared.
 * Returns zones ordered by position; `rates` follows the sessions order
 * (brakings with a lock-up every 10 laps, null without the lock-ups file).
 */
export function lockZones(sessions) {
  const per = sessions.map((s) => ({
    laps: completeLaps(s.telemetry),
    known: Boolean(s.telemetry?.has_locks),
    brakings: lockedBrakings(s.telemetry?.locks),
  }));
  const all = per.flatMap((p, i) => p.brakings.map((b) => ({ ...b, i }))).sort((a, b) => a.m - b.m);
  const zones = [];
  for (const b of all) {
    const z = zones[zones.length - 1];
    if (z && b.m - z.to <= SAME_ZONE_M) { z.to = b.m; z.items.push(b); }
    else zones.push({ from: b.m, to: b.m, items: [b] });
  }
  return zones.map((z) => ({
    from: z.from,
    to: z.to,
    center: Math.round(medianOf(z.items.map((b) => b.m))),
    kmh: Math.round(mean(z.items.map((b) => b.kmh))),
    brake: Math.round(mean(z.items.map((b) => b.brake))),
    front: z.items.filter((b) => b.axle !== 'R').length,
    rear: z.items.filter((b) => b.axle !== 'F').length,
    total: z.items.length,
    rates: per.map((p, i) => (p.known && p.laps ? (z.items.filter((b) => b.i === i).length / p.laps) * 10 : null)),
  }));
}

/** Key figures of one imported session. */
export function stintSummary(session) {
  const t = session.telemetry;
  if (!t) return null;
  const clean = (t.laps || []).filter(isCleanLap);
  const times = clean.map((l) => l.ms);
  const best = times.length ? Math.min(...times) : null;
  const typical = median(times);
  const laps = completeLaps(t);
  const nrg = medianOf(clean.map((l) => l.nrg));
  const fuel = medianOf(clean.map((l) => l.fuel));
  // The first clean laps start from a full battery: they say nothing on how it was managed.
  const settled = clean.slice(2);
  const socMin = nums(settled.map((l) => l.soc_min));
  const socMax = nums(settled.map((l) => l.soc_max));
  return {
    id: session.id,
    date: session.session_date,
    kind: session.kind,
    laps,
    clean: clean.length,
    best_ms: best,
    typical_ms: typical,
    gap_s: best != null && typical != null ? (typical - best) / 1000 : null,
    locks_per_lap: t.has_locks && laps ? lockedBrakings(t.locks).length / laps : null,
    soc_min: socMin.length ? Math.min(...socMin) : null,
    soc_max: socMax.length ? Math.max(...socMax) : null,
    nrg,
    fuel,
    nrg_laps: nrg ? Math.floor(100 / nrg) : null,
    bias: mode(clean.map((l) => l.bias)),
    map: mode(clean.map((l) => l.map_end)),
    tc: mode(clean.map((l) => l.tc)),
    track_temp: medianOf(clean.map((l) => l.track_temp)),
    wet: Math.max(0, ...nums(clean.map((l) => l.wet))),
    hybrid: socMin.length > 0 && Math.max(...socMax) > 0,
  };
}

/** Battery at the end of each complete lap, for the chart. */
export function batteryRows(session) {
  return (session.telemetry?.laps || [])
    .filter((l) => l.complete)
    .map((l) => ({ lap: l.n, end: l.soc_end, range: [l.soc_min, l.soc_max], map: l.map_end }));
}

/** Sessions with telemetry, oldest first. */
export function importedSessions(sessions) {
  return sessions.filter((s) => s.telemetry)
    .sort((a, b) => String(a.telemetry.import_key).localeCompare(String(b.telemetry.import_key)));
}
