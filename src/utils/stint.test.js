import { describe, expect, it } from 'vitest';
import { buildStints, kindFromSession, matchCar, matchTrack, parseCsv, parseStintFileName, stintToSession } from './stintImport';
import { importedSessions, lockZones, lockedBrakings, stintSummary } from './stintAnalysis';

const HEAD = 'Pilota;Pista;Auto;Classe;Sessione;Stint;Giro;Completo;Valido;Box;Ibrida;Tempo_s;Batt_inizio;Batt_fine;Batt_min;Batt_max;Sec_batt_alta;Sec_batt_bassa;NRG_inizio;NRG_fine;NRG_usato;Fuel_inizio;Fuel_fine;Fuel_usato;Mappa_inizio;Mappa_fine;Mappa_max;Regen_kW_min;Regen_kW_max;Bias_ant_inizio;Bias_ant_fine;Migration_inizio;Migration_fine;TC;Frenate;Frenate_batt_alta;Blocc_ant;Blocc_post;Temp_pista;Bagnato_pct';
const lap = (n, s, { complete = 'TRUE', valid = 'TRUE', box = 'FALSE' } = {}) =>
  `D;Autódromo José Carlos Pace;Car #1;Hyper;10;1;${n};${complete};${valid};${box};TRUE;${s};50;48;45;60,5;0;0;90;87;3,42;50;48;1,88;4;3;5;-41;164;52,8;52,8;0;0;7;18;0;1;0;24,1;0`;
const PREFIX = '20261223_175128_Autódromo-José-Carlos-Pace_BMW-M-Hybrid-V8';
const giri = ['\uFEFF' + HEAD, lap(0, '127,3', { complete: 'FALSE' }), lap(1, '86,263'), lap(2, '85,154'), lap(3, '87,25', { valid: 'FALSE' }), lap(4, '95,075', { box: 'TRUE' }), lap(5, '86,1'), 'D;troncata'].join('\r\n');
const bloccaggi = ['\uFEFFGiro;Asse;Distanza_m;Velocita_kmh;Durata_s;Slip_max_pct;Freno_pct;Batteria;Bias_ant',
  '1;Anteriore;300;173;0,37;100;65;51;52,8', '1;Anteriore;319;154;0,55;100;25;52;52,8', '1;Posteriore;358;118;0,17;100;20;54;52,8',
  '2;Anteriore;2310;105;0,42;100;53;59;52,8', '5;Anteriore;335;121;0,1;63;61;57;52,8'].join('\n');
const files = [{ name: `${PREFIX}_giri.csv`, text: giri }, { name: `${PREFIX}_bloccaggi.csv`, text: bloccaggi }, { name: `${PREFIX}_campioni.csv`, text: 'x' }];
const tracks = [{ track_id: 'lmu-interlagos-pg', track_name: 'Interlagos' }, { track_id: 'lmu-monza-gp', track_name: 'Monza' }, { track_id: 'lmu-monza-cv', track_name: 'Monza Curva Grande' }];
const cars = [{ car_id: 'lmu-BMW-M-Hybrid', car_name: 'BMW M Hybrid V8' }, { car_id: 'lmu-bmw-m4-GT3', car_name: 'BMW M4 GT3' }, { car_id: 'lmu-toyota-GR010', car_name: 'Toyota GR010' }];

describe('stint import', () => {
  it('reads the file name, also with decomposed accents', () => {
    expect(parseStintFileName(`${PREFIX}_giri.csv`.normalize('NFD'))).toMatchObject({ key: '20261223_175128', car: 'BMW M Hybrid V8', type: 'giri' });
    expect(parseStintFileName(`${PREFIX}_campioni.csv`)).toBeNull();
    expect(parseStintFileName('altro.csv')).toBeNull();
  });
  it('skips truncated rows', () => {
    expect(parseCsv(giri)).toHaveLength(6);
    expect(parseCsv('')).toEqual([]);
  });
  it('keeps only complete, valid laps without a stop as pace laps', () => {
    const [s] = buildStints(files);
    expect(s.clean.map((l) => l.ms)).toEqual([86263, 85154, 86100]);
    expect(s).toMatchObject({ session_date: '2026-12-23', time: '17:51', kind: 'race', importable: true, hasLocksFile: true });
  });
  it('builds the payload and the plan week of the session day', () => {
    const [s] = buildStints(files);
    const p = stintToSession(s, { track_id: 't', car_id: 'c', planStart: '2026-12-09' });
    expect(p).toMatchObject({ sim: 'LMU', invalid_laps: 1, plan_week: 3 });
    expect(p.telemetry.import_key).toBe('20261223_175128');
    expect(stintToSession(s, { track_id: 't', planStart: '2027-01-04' }).plan_week).toBeNull();
  });
  it('matches game names to the catalogue and leaves doubtful ones empty', () => {
    expect(matchTrack('Autódromo José Carlos Pace', tracks)).toBe('lmu-interlagos-pg');
    expect(matchTrack('Monza Curva Grande Circuit', tracks)).toBe('lmu-monza-cv');
    expect(matchCar('BMW M Hybrid V8', cars)).toBe('lmu-BMW-M-Hybrid');
    expect(matchCar('Toyota TR010', cars)).toBe('lmu-toyota-GR010');
    expect(matchCar('Chevrolet Camaro ZL1', cars)).toBe('');
    expect(matchCar('Chevrolet Camaro ZL1', cars, { 'chevrolet camaro zl1': 'lmu-bmw-m4-GT3' })).toBe('lmu-bmw-m4-GT3');
  });
  it('maps the LMU session index', () => {
    expect([1, 5, 10].map(kindFromSession)).toEqual(['long_run', 'time_attack', 'race']);
  });
});

describe('stint analysis', () => {
  const [stint] = buildStints(files);
  const session = { id: 'a', ...stintToSession(stint, { track_id: 't', car_id: 'c' }) };
  it('counts consecutive lock-ups of one braking once', () => {
    const b = lockedBrakings(session.telemetry.locks);
    expect(b).toHaveLength(3);
    expect(b[0]).toMatchObject({ lap: 1, m: 300, kmh: 173, count: 3, axle: 'FR' });
  });
  it('groups brakings by corner and compares sessions', () => {
    const quiet = { id: 'b', telemetry: { ...session.telemetry, locks: [] } };
    const old = { id: 'c', telemetry: { ...session.telemetry, locks: [], has_locks: false } };
    const zones = lockZones([session, quiet, old]);
    expect(zones.map((z) => z.total)).toEqual([2, 1]);
    expect(zones[0].rates).toEqual([4, 0, null]); // 2 brakings in 5 complete laps
  });
  it('summarises the stint', () => {
    expect(stintSummary(session)).toMatchObject({ laps: 5, clean: 3, best_ms: 85154, typical_ms: 86100, nrg: 3.42, nrg_laps: 29, bias: 52.8, map: 3 });
    expect(stintSummary({ id: 'x' })).toBeNull();
    expect(importedSessions([{ id: 'x' }, session])).toHaveLength(1);
  });
});
