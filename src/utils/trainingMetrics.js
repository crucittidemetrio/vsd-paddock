// Training-log metrics. Must stay in sync with computeMetrics() in
// cloud/functions/training-insights/index.ts (the server recomputes them
// on save: the client value is only a live preview).
//
//   best    = fastest valid lap
//   median5 = median of the 5 fastest valid laps (clean pace)
//   stdev10 = sample standard deviation of the 10 fastest valid laps
//   valid%  = valid / (valid + invalid)

export const MIN_LAP_MS = 20_000;
export const MAX_LAP_MS = 1_200_000;

/** "1:23.456" | "1:23,456" | "83.456" -> ms, or null when not parsable. */
export function parseLapTime(raw) {
  const value = String(raw ?? '').trim().replace(',', '.');
  const m = /^(?:(\d{1,2}):)?(\d{1,3})\.(\d{1,3})$/.exec(value);
  if (!m) return null;
  const minutes = m[1] ? Number(m[1]) : 0;
  const seconds = Number(m[2]);
  if (m[1] && seconds >= 60) return null;
  const millis = Number(m[3].padEnd(3, '0'));
  const ms = (minutes * 60 + seconds) * 1000 + millis;
  return ms >= MIN_LAP_MS && ms <= MAX_LAP_MS ? ms : null;
}

/** ms -> "m:ss.mmm" */
export function formatLapMs(ms) {
  if (ms == null || !Number.isFinite(Number(ms))) return '—';
  const total = Math.round(Number(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const milli = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}

/**
 * Parses a pasted block of lap times (one per line, or separated by
 * spaces/semicolons). Returns the valid laps and the unreadable tokens.
 */
export function parseLapList(text) {
  const tokens = String(text ?? '').split(/[\s;]+/).filter(Boolean);
  const laps = [];
  const rejected = [];
  for (const t of tokens) {
    const ms = parseLapTime(t);
    if (ms == null) rejected.push(t);
    else laps.push(ms);
  }
  return { laps, rejected };
}

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export function stdev(values) {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1);
  return Math.round(Math.sqrt(variance));
}

export function computeSessionMetrics(lapsMs, invalidLaps = 0) {
  const sorted = [...lapsMs].sort((a, b) => a - b);
  const total = lapsMs.length + invalidLaps;
  return {
    best_ms: sorted.length ? sorted[0] : null,
    median5_ms: median(sorted.slice(0, 5)),
    stdev10_ms: stdev(sorted.slice(0, 10)),
    valid_pct: total > 0 ? Math.round((lapsMs.length / total) * 10000) / 100 : null,
  };
}

/** Gap vs a reference lap, in percent (null when not computable). */
export function gapPct(ms, refMs) {
  if (ms == null || refMs == null) return null; // Number(null) === 0: guard explicitly
  if (!Number.isFinite(Number(ms)) || !Number.isFinite(Number(refMs)) || Number(refMs) <= 0) return null;
  return ((Number(ms) - Number(refMs)) / Number(refMs)) * 100;
}

/**
 * Progress per sim/track/car combo: baseline = oldest session with a best,
 * latest = most recent. Delta < 0 means faster. Sessions: any order.
 */
export function buildProgress(sessions) {
  const combos = new Map();
  for (const s of sessions) {
    if (s.best_ms == null) continue;
    const key = `${s.sim}|${s.track_id}|${s.car_id || ''}`;
    if (!combos.has(key)) combos.set(key, { sim: s.sim, track_id: s.track_id, car_id: s.car_id || null, sessions: [] });
    combos.get(key).sessions.push(s);
  }
  return [...combos.values()].map((c) => {
    const ordered = [...c.sessions].sort((a, b) => String(a.session_date).localeCompare(String(b.session_date)));
    const first = ordered[0];
    const last = ordered[ordered.length - 1];
    const bestEver = Math.min(...ordered.map((x) => x.best_ms));
    return {
      ...c,
      sessions: ordered,
      count: ordered.length,
      first_best_ms: first.best_ms,
      last_best_ms: last.best_ms,
      best_ever_ms: bestEver,
      delta_ms: last.best_ms - first.best_ms,
      last_median5_ms: last.median5_ms ?? null,
      last_stdev10_ms: last.stdev10_ms ?? null,
    };
  }).sort((a, b) => b.count - a.count);
}

/** Current plan week (1-12) from a start date, or null. */
export function planWeek(planStart, today = new Date()) {
  if (!planStart) return null;
  const start = new Date(`${String(planStart).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  const days = Math.floor((today.getTime() - start.getTime()) / 86_400_000);
  if (days < 0) return null;
  return Math.min(12, Math.floor(days / 7) + 1);
}
