// Reads the CSV files written by the VSD Hybrid SimHub plugin
// (Documents\VSD-Hybrid) and turns them into training sessions.
//
// One stint = files sharing the same prefix:
//   20261223_175128_<track>_<car>_giri.csv        one row per lap (required)
//   20261223_175128_<track>_<car>_bloccaggi.csv   one row per lock-up (optional)
// "_campioni" and "_comandi" are ignored: too large / not needed here.

import { MAX_LAP_MS, MIN_LAP_MS, planWeek } from './trainingMetrics';

const FILE_RE = /^(\d{8}_\d{6})_(.+)_([^_]+)_(giri|bloccaggi)\.csv$/i;
export const MIN_CLEAN_LAPS = 3;

// Game names that do not resemble the catalogue ones.
const TRACK_ALIASES = {
  'autodromo jose carlos pace': 'lmu-interlagos-pg',
  'autodromo enzo e dino ferrari': 'lmu-imola-gp',
  'monza curva grande circuit': 'lmu-monza-cv',
};
const CAR_ALIASES = { 'toyota tr010': 'lmu-toyota-GR010' };

/** Lowercase, no accents, words separated by single spaces. */
export function normalizeName(value) {
  return String(value ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function parseStintFileName(name) {
  // Browsers may deliver accents in decomposed form.
  const m = FILE_RE.exec(String(name).normalize('NFC'));
  if (!m) return null;
  return { key: m[1], track: m[2].replace(/-/g, ' '), car: m[3].replace(/-/g, ' '), type: m[4].toLowerCase() };
}

/** "1.234,5" is never produced by the plugin: only the decimal comma matters. */
function num(value) {
  if (value == null || value === '') return null;
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Semicolon CSV without quoting (the plugin strips ";" from text cells). */
export function parseCsv(text) {
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const header = lines[0].split(';');
  return lines.slice(1)
    .map((l) => l.split(';'))
    .filter((cells) => cells.length === header.length) // a row being written when SimHub closed
    .map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i]])));
}

function lapFromRow(r) {
  return {
    n: num(r.Giro),
    ms: Math.round((num(r.Tempo_s) ?? 0) * 1000),
    complete: r.Completo === 'TRUE',
    valid: r.Valido === 'TRUE',
    pit: r.Box === 'TRUE',
    soc_start: num(r.Batt_inizio), soc_end: num(r.Batt_fine),
    soc_min: num(r.Batt_min), soc_max: num(r.Batt_max),
    nrg: num(r.NRG_usato), fuel: num(r.Fuel_usato),
    map_start: num(r.Mappa_inizio), map_end: num(r.Mappa_fine),
    bias: num(r.Bias_ant_inizio), tc: num(r.TC),
    track_temp: num(r.Temp_pista), wet: num(r.Bagnato_pct),
  };
}

function lockFromRow(r) {
  return {
    lap: num(r.Giro), axle: r.Asse === 'Posteriore' ? 'R' : 'F',
    m: num(r.Distanza_m), kmh: num(r.Velocita_kmh), s: num(r.Durata_s), brake: num(r.Freno_pct),
  };
}

/** Complete, valid, not through the pits: the laps that measure pace. */
export const isCleanLap = (l) => l.complete && l.valid && !l.pit && l.ms >= MIN_LAP_MS && l.ms <= MAX_LAP_MS;

/** LMU session index: 1-4 practice, 5-8 qualifying, 9 warm-up, 10+ race. */
export function kindFromSession(index) {
  if (index >= 10) return 'race';
  if (index >= 5 && index <= 8) return 'time_attack';
  return 'long_run';
}

/** Share of common words between two names, 0-1. */
function similarity(a, b) {
  const x = new Set(normalizeName(a).split(' ').filter(Boolean));
  const y = new Set(normalizeName(b).split(' ').filter(Boolean));
  if (!x.size || !y.size) return 0;
  const common = [...x].filter((w) => y.has(w)).length;
  return common / (x.size + y.size - common);
}

function matchCatalogue(rawName, rows, idKey, nameKey, aliases, learned) {
  const key = normalizeName(rawName);
  const known = learned?.[key] || aliases[key];
  if (known && rows.some((r) => r[idKey] === known)) return known;
  const scored = rows
    .map((r) => ({ id: r[idKey], score: similarity(rawName, r[nameKey]) }))
    .sort((a, b) => b.score - a.score);
  // An uncertain or tied match is left to the driver.
  if (!scored.length || scored[0].score < 0.6 || scored[1]?.score === scored[0].score) return '';
  return scored[0].id;
}

export const matchTrack = (raw, tracks, learned) => matchCatalogue(raw, tracks, 'track_id', 'track_name', TRACK_ALIASES, learned);
export const matchCar = (raw, cars, learned) => matchCatalogue(raw, cars, 'car_id', 'car_name', CAR_ALIASES, learned);

/** Groups the chosen files by stint. files: [{ name, text }] */
export function buildStints(files) {
  const groups = new Map();
  for (const f of files) {
    const info = parseStintFileName(f.name);
    if (!info) continue;
    if (!groups.has(info.key)) groups.set(info.key, { key: info.key, track: info.track, car: info.car });
    groups.get(info.key)[info.type] = f.text;
  }
  return [...groups.values()].filter((g) => g.giri != null).map((g) => {
    const rows = parseCsv(g.giri);
    const laps = rows.map(lapFromRow).filter((l) => l.n != null);
    const locks = parseCsv(g.bloccaggi).map(lockFromRow).filter((l) => l.m != null && l.lap != null);
    const clean = laps.filter(isCleanLap);
    const d = g.key;
    return {
      key: g.key,
      raw_track: rows[0]?.Pista || g.track,
      raw_car: g.car,
      session_date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
      time: `${d.slice(9, 11)}:${d.slice(11, 13)}`,
      kind: kindFromSession(num(rows[0]?.Sessione) ?? 0),
      laps,
      locks,
      hasLocksFile: g.bloccaggi != null,
      clean,
      importable: clean.length >= MIN_CLEAN_LAPS,
    };
  }).sort((a, b) => a.key.localeCompare(b.key));
}

/** Payload for training.log.save. */
export function stintToSession(stint, { track_id, car_id, planStart }) {
  const totalMs = stint.laps.reduce((sum, l) => sum + (l.complete ? l.ms : 0), 0);
  const day = new Date(`${stint.session_date}T12:00:00`);
  const week = (planStart && String(planStart).slice(0, 10) <= stint.session_date) ? planWeek(planStart, day) : null;
  return {
    sim: 'LMU',
    track_id,
    car_id: car_id || null,
    session_date: stint.session_date,
    kind: stint.kind,
    duration_min: Math.max(1, Math.min(720, Math.round(totalMs / 60000))),
    plan_week: week,
    laps_ms: stint.clean.map((l) => l.ms),
    invalid_laps: stint.laps.filter((l) => l.complete && !l.valid).length,
    telemetry: {
      v: 1,
      import_key: stint.key,
      raw_track: stint.raw_track,
      raw_car: stint.raw_car,
      has_locks: stint.hasLocksFile,
      laps: stint.laps,
      locks: stint.locks,
    },
  };
}
