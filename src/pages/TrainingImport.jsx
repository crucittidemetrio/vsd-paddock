import { useState } from 'react';
import { useSaveTrainingSession } from '../hooks/useTrainingLog';
import { formatCar, formatDate, formatTrack } from '../utils/format';
import { formatLapMs, median } from '../utils/trainingMetrics';
import {
  MIN_CLEAN_LAPS, buildStints, matchCar, matchTrack, normalizeName, parseStintFileName, stintToSession,
} from '../utils/stintImport';
import base from './TrainingLog.module.css';
import styles from './TrainingStints.module.css';

const LEARNED_KEY = 'vsd_stint_names';

function readLearned() {
  try { return JSON.parse(localStorage.getItem(LEARNED_KEY)) || {}; } catch { return {}; }
}
function remember(kind, raw, id) {
  if (!id) return;
  try {
    const all = readLearned();
    all[kind] = { ...all[kind], [normalizeName(raw)]: id };
    localStorage.setItem(LEARNED_KEY, JSON.stringify(all));
  } catch { /* private mode: the choice is simply not remembered */ }
}

/** Import of the CSV files written by the VSD Hybrid SimHub plugin. */
export default function TrainingImport({ tracks, cars, planStart, importedKeys }) {
  const save = useSaveTrainingSession();
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleFiles(e) {
    const input = e.target;
    const files = [...input.files];
    setMessage(''); setError('');
    // Raw samples can weigh several MB: only the useful files are read.
    const useful = files.filter((f) => parseStintFileName(f.name));
    try {
      const read = await Promise.all(useful.map(async (f) => ({ name: f.name, text: await f.text() })));
      const learned = readLearned();
      const stints = buildStints(read);
      if (!stints.length) {
        setRows([]);
        setError('Nessuno stint trovato. Scegli i file che finiscono con _giri.csv e _bloccaggi.csv, senza rinominarli.');
        return;
      }
      setRows(stints.map((stint) => {
        const done = importedKeys.has(stint.key);
        return {
          stint,
          done,
          track_id: matchTrack(stint.raw_track, tracks, learned.track),
          car_id: matchCar(stint.raw_car, cars, learned.car),
          selected: stint.importable && !done,
          error: '',
        };
      }));
    } catch (err) {
      setError(`Lettura non riuscita: ${err.message}`);
    } finally {
      input.value = ''; // the same files can be chosen again
    }
  }

  const update = (key, patch) => setRows((all) => all.map((r) => (r.stint.key === key ? { ...r, ...patch } : r)));
  const selected = rows.filter((r) => r.selected && !r.done);
  const missing = selected.filter((r) => !r.track_id || !r.car_id);

  async function handleImport() {
    setBusy(true); setMessage(''); setError('');
    let ok = 0;
    for (const r of selected) {
      try {
        await save.mutateAsync(stintToSession(r.stint, { track_id: r.track_id, car_id: r.car_id, planStart }));
        remember('track', r.stint.raw_track, r.track_id);
        remember('car', r.stint.raw_car, r.car_id);
        update(r.stint.key, { done: true, selected: false, error: '' });
        ok += 1;
      } catch (err) {
        update(r.stint.key, { error: err.message || 'Importazione non riuscita' });
      }
    }
    setBusy(false);
    if (ok) setMessage(ok === 1 ? 'Stint importato' : `${ok} stint importati`);
    if (ok < selected.length) setError('Alcuni stint non sono stati importati: vedi il motivo nell’elenco.');
  }

  return (
    <section className={base.card}>
      <div className={base.cardTitle}>Importa stint da SimHub</div>
      <div className={base.note}>
        Scegli i file da <code>Documenti\VSD-Hybrid</code>. Puoi selezionarli tutti insieme: quelli che non servono vengono ignorati.
      </div>
      <label className={styles.file}>File dello stint
        <input type="file" accept=".csv" multiple onChange={handleFiles} disabled={busy} />
      </label>

      {rows.length > 0 && (
        <ul className={styles.stints}>
          {rows.map((r) => {
            const { stint } = r;
            const times = stint.clean.map((l) => l.ms);
            return (
              <li key={stint.key} className={styles.stint}>
                <label className={styles.pick}>
                  <input type="checkbox" checked={r.selected} disabled={r.done || !stint.importable || busy}
                    onChange={(e) => update(stint.key, { selected: e.target.checked })} />
                  <span>
                    <strong>{formatDate(stint.session_date)} {stint.time}</strong> · {stint.raw_track} · {stint.raw_car}
                  </span>
                </label>
                <div className={base.preview}>
                  <span>{stint.kind === 'race' ? 'Gara' : stint.kind === 'time_attack' ? 'Qualifica' : 'Prove'}</span>
                  <span>{stint.clean.length} giri puliti</span>
                  {times.length > 0 && <span>Best {formatLapMs(Math.min(...times))}</span>}
                  {times.length > 0 && <span>Tipico {formatLapMs(median(times))}</span>}
                </div>
                {r.done && <span className={base.good}>Già importato</span>}
                {!r.done && !stint.importable && (
                  <span className={base.muted}>Servono almeno {MIN_CLEAN_LAPS} giri completi, validi e senza sosta</span>
                )}
                {!r.done && stint.importable && !stint.hasLocksFile && (
                  <span className={base.muted}>Manca il file dei bloccaggi: lo stint entra senza mappa delle staccate</span>
                )}
                {!r.done && r.selected && (
                  <div className={base.grid2}>
                    <label>Pista
                      <select value={r.track_id} onChange={(e) => update(stint.key, { track_id: e.target.value })} disabled={busy}>
                        <option value="">— scegli —</option>
                        {tracks.map((t) => <option key={t.track_id} value={t.track_id}>{formatTrack(t.track_id, tracks)}</option>)}
                      </select>
                    </label>
                    <label>Auto
                      <select value={r.car_id} onChange={(e) => update(stint.key, { car_id: e.target.value })} disabled={busy}>
                        <option value="">— scegli —</option>
                        {cars.map((c) => <option key={c.car_id} value={c.car_id}>{formatCar(c.car_id, cars)}</option>)}
                      </select>
                    </label>
                  </div>
                )}
                {r.error && <span className={base.error}>{r.error}</span>}
              </li>
            );
          })}
        </ul>
      )}

      <div role="status" aria-live="polite">
        {message && <span className={base.good}>{message}</span>}
      </div>
      {error && <div className={base.error} role="alert">{error}</div>}
      {selected.length > 0 && (
        <div className={base.row}>
          <button type="button" className={base.primary} onClick={handleImport} disabled={busy || missing.length > 0}>
            {busy ? 'Importazione…' : selected.length === 1 ? 'Importa lo stint' : `Importa ${selected.length} stint`}
          </button>
          {missing.length > 0 && <span className={base.muted}>Scegli pista e auto per ogni stint selezionato</span>}
        </div>
      )}
    </section>
  );
}
