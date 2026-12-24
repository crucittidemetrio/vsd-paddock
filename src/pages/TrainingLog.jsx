import { useMemo, useState } from 'react';
import { useCars } from '../hooks/useLookups';
import {
  useDeleteTrainingSession, useSaveTrainingProfile, useSaveTrainingSession, useTrainingLog,
} from '../hooks/useTrainingLog';
import { formatCar, formatDate, formatTrack } from '../utils/format';
import {
  buildProgress, computeSessionMetrics, formatLapMs, gapPct, parseLapList, planWeek,
} from '../utils/trainingMetrics';
import TrainingCharts from './TrainingCharts';
import TrainingImport from './TrainingImport';
import TrainingStints from './TrainingStints';
import HypercarProgram from './HypercarProgram';
import styles from './TrainingLog.module.css';

const KINDS = [
  { id: 'baseline', label: 'Baseline' },
  { id: 'drill', label: 'Esercizio mirato' },
  { id: 'time_attack', label: 'Time attack' },
  { id: 'long_run', label: 'Long run' },
  { id: 'race', label: 'Gara' },
  { id: 'other', label: 'Altro' },
];
const KIND_LABEL = Object.fromEntries(KINDS.map(k => [k.id, k.label]));

const today = () => new Date().toISOString().slice(0, 10);

function emptyForm(week) {
  return {
    id: null, session_date: today(), track_id: '', car_id: '', kind: 'drill', duration_min: '',
    plan_week: week || '', lapsText: '', invalid_laps: 0,
    focus: '', insight: '', next_action: '', setup_note: '',
  };
}

function formFromSession(s) {
  return {
    id: s.id,
    session_date: s.session_date,
    track_id: s.track_id,
    car_id: s.car_id || '',
    kind: s.kind,
    duration_min: s.duration_min ?? '',
    plan_week: s.plan_week ?? '',
    lapsText: (s.laps_ms || []).map(formatLapMs).join('\n'),
    invalid_laps: s.invalid_laps || 0,
    focus: s.focus || '',
    insight: s.insight || '',
    next_action: s.next_action || '',
    setup_note: s.setup_note || '',
  };
}

function fmtDelta(ms) {
  if (ms == null) return '—';
  const sign = ms > 0 ? '+' : ms < 0 ? '−' : '';
  return `${sign}${(Math.abs(ms) / 1000).toFixed(3)}s`;
}

/**
 * Registro allenamento personale + progressi. I dati arrivano già filtrati
 * dal server: il pilota riceve solo le proprie sessioni, l'admin può
 * scegliere un pilota (sola lettura).
 */
export default function TrainingLog({ sim, tracks }) {
  const [viewDriver, setViewDriver] = useState('');
  const logQuery = useTrainingLog(viewDriver || undefined);
  const carsQuery = useCars(sim);
  const saveSession = useSaveTrainingSession();
  const deleteSession = useDeleteTrainingSession();
  const saveProfile = useSaveTrainingProfile();

  const data = logQuery.data;
  const readOnly = Boolean(data?.read_only);
  const profile = data?.profile || {};
  const week = planWeek(profile.plan_start);
  const cars = carsQuery.data || [];

  const [form, setForm] = useState(() => emptyForm(null));
  const [formError, setFormError] = useState('');
  const [profileDraft, setProfileDraft] = useState(null);
  const [selectedCombo, setSelectedCombo] = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const parsed = useMemo(() => parseLapList(form.lapsText), [form.lapsText]);
  const preview = useMemo(
    () => computeSessionMetrics(parsed.laps, Number(form.invalid_laps) || 0),
    [parsed.laps, form.invalid_laps],
  );

  const sessions = useMemo(
    () => (data?.sessions || []).filter(s => s.sim === sim),
    [data?.sessions, sim],
  );
  const importedKeys = useMemo(
    () => new Set((data?.sessions || []).map(s => s.telemetry?.import_key).filter(Boolean)),
    [data?.sessions],
  );
  const progress = useMemo(() => buildProgress(sessions), [sessions]);
  // Reference per (sim, track, car): fastest lap of the other pilots + own best
  // (computed server-side, same visibility as the team records).
  const refByCombo = useMemo(() => {
    const m = {};
    (data?.references || []).forEach(r => { m[`${r.sim}|${r.track_id}|${r.car_id}`] = r; });
    return m;
  }, [data?.references]);
  const refFor = c => (c.car_id ? refByCombo[`${c.sim}|${c.track_id}|${c.car_id}`] || null : null);

  const sortedTracks = [...tracks].sort((a, b) =>
    formatTrack(a.track_id, tracks).localeCompare(formatTrack(b.track_id, tracks)));

  const comboKey = c => `${c.track_id}|${c.car_id || ''}`;
  const activeCombo = progress.find(c => comboKey(c) === selectedCombo) || progress[0] || null;

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!form.track_id) return setFormError('Scegli la pista.');
    if (parsed.rejected.length) return setFormError(`Tempi non leggibili: ${parsed.rejected.slice(0, 5).join(', ')}`);
    if (!parsed.laps.length && !Number(form.invalid_laps)) return setFormError('Incolla almeno un tempo sul giro.');
    try {
      await saveSession.mutateAsync({
        id: form.id || undefined,
        sim,
        track_id: form.track_id,
        car_id: form.car_id || null,
        session_date: form.session_date,
        kind: form.kind,
        duration_min: form.duration_min === '' ? null : Number(form.duration_min),
        plan_week: form.plan_week === '' ? null : Number(form.plan_week),
        laps_ms: parsed.laps,
        invalid_laps: Number(form.invalid_laps) || 0,
        focus: form.focus,
        insight: form.insight,
        next_action: form.next_action,
        setup_note: form.setup_note,
      });
      setForm(emptyForm(week));
    } catch (err) {
      setFormError(err.message || 'Salvataggio non riuscito');
    }
  }

  async function handleDelete(s) {
    if (!window.confirm('Eliminare questa sessione?')) return;
    try {
      await deleteSession.mutateAsync(s.id);
      if (form.id === s.id) setForm(emptyForm(week));
    } catch (err) {
      setFormError(err.message || 'Eliminazione non riuscita');
    }
  }

  async function handleProfileSave() {
    try {
      await saveProfile.mutateAsync({
        plan_start: profileDraft.plan_start || null,
        target_pct: profileDraft.target_pct === '' ? null : Number(profileDraft.target_pct),
      });
      setProfileDraft(null);
    } catch (err) {
      setFormError(err.message || 'Salvataggio profilo non riuscito');
    }
  }

  if (logQuery.isLoading) return <div className={styles.note}>Caricamento…</div>;
  if (logQuery.error) return <div className={styles.error}>Errore: {logQuery.error.message}</div>;

  return (
    <div className={styles.wrap}>
      {data?.is_admin && data.pilots && (
        <div className={styles.adminBar}>
          <label>
            Pilota
            <select value={viewDriver} onChange={e => { setViewDriver(e.target.value); setForm(emptyForm(null)); }}>
              <option value="">I miei dati</option>
              {data.pilots.filter(p => p.driver_id !== data.driver_code || viewDriver).map(p => (
                <option key={p.driver_id} value={p.driver_id}>{p.display_name}</option>
              ))}
            </select>
          </label>
          {readOnly && <span className={styles.badge}>Sola lettura</span>}
        </div>
      )}

      <section className={styles.card}>
        <div className={styles.cardTitle}>Piano 12 settimane</div>
        {profileDraft && !readOnly ? (
          <div className={styles.row}>
            <label>Inizio piano
              <input type="date" value={profileDraft.plan_start || ''}
                onChange={e => setProfileDraft(d => ({ ...d, plan_start: e.target.value }))} />
            </label>
            <label>Obiettivo gap (%)
              <input type="number" step="0.1" min="0" max="50" value={profileDraft.target_pct}
                onChange={e => setProfileDraft(d => ({ ...d, target_pct: e.target.value }))} />
            </label>
            <button type="button" className={styles.primary} onClick={handleProfileSave} disabled={saveProfile.isPending}>Salva</button>
            <button type="button" className={styles.ghost} onClick={() => setProfileDraft(null)}>Annulla</button>
          </div>
        ) : (
          <div className={styles.row}>
            <span>{week ? `Settimana ${week} di 12` : 'Piano non avviato'}</span>
            <span className={styles.muted}>
              {profile.plan_start ? `Inizio ${formatDate(profile.plan_start)}` : ''}
              {profile.target_pct != null ? ` · Obiettivo gap ≤ ${profile.target_pct}%` : ''}
            </span>
            {!readOnly && (
              <button type="button" className={styles.ghost}
                onClick={() => setProfileDraft({ plan_start: profile.plan_start || today(), target_pct: profile.target_pct ?? '' })}>
                Imposta
              </button>
            )}
          </div>
        )}
      </section>

      {sim === 'LMU' && <HypercarProgram week={week} />}

      {sim === 'LMU' && !readOnly && (
        <TrainingImport
          tracks={sortedTracks}
          cars={cars}
          planStart={profile.plan_start}
          importedKeys={importedKeys}
        />
      )}

      {!readOnly && (
        <form className={styles.card} onSubmit={handleSubmit}>
          <div className={styles.cardTitle}>{form.id ? 'Modifica sessione' : 'Nuova sessione'} · {sim}</div>
          <div className={styles.grid}>
            <label>Data
              <input type="date" value={form.session_date} onChange={e => set('session_date', e.target.value)} required />
            </label>
            <label>Pista
              <select value={form.track_id} onChange={e => set('track_id', e.target.value)} required>
                <option value="">— scegli —</option>
                {sortedTracks.map(t => <option key={t.track_id} value={t.track_id}>{formatTrack(t.track_id, tracks)}</option>)}
              </select>
            </label>
            <label>Auto
              <select value={form.car_id} onChange={e => set('car_id', e.target.value)}>
                <option value="">— non specificata —</option>
                {cars.map(c => <option key={c.car_id} value={c.car_id}>{formatCar(c.car_id, cars)}</option>)}
              </select>
            </label>
            <label>Tipo
              <select value={form.kind} onChange={e => set('kind', e.target.value)}>
                {KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
            <label>Durata (min)
              <input type="number" min="1" max="720" value={form.duration_min} onChange={e => set('duration_min', e.target.value)} />
            </label>
            <label>Settimana piano
              <input type="number" min="1" max="12" value={form.plan_week} placeholder={week || ''} onChange={e => set('plan_week', e.target.value)} />
            </label>
          </div>

          <label className={styles.block}>Tempi sul giro validi (uno per riga, es. 1:42.350)
            <textarea rows={6} value={form.lapsText} onChange={e => set('lapsText', e.target.value)} spellCheck={false} />
          </label>
          <div className={styles.row}>
            <label>Giri non validi
              <input type="number" min="0" max="1000" value={form.invalid_laps} onChange={e => set('invalid_laps', e.target.value)} />
            </label>
            <div className={styles.preview}>
              <span>Giri: {parsed.laps.length}</span>
              <span>Best: {formatLapMs(preview.best_ms)}</span>
              <span>Mediana top5: {formatLapMs(preview.median5_ms)}</span>
              <span>Costanza (σ top10): {preview.stdev10_ms != null ? `${(preview.stdev10_ms / 1000).toFixed(3)}s` : '—'}</span>
              <span>Validi: {preview.valid_pct != null ? `${preview.valid_pct}%` : '—'}</span>
            </div>
          </div>
          {parsed.rejected.length > 0 && (
            <div className={styles.error}>Non leggibili: {parsed.rejected.slice(0, 8).join(', ')}</div>
          )}

          <div className={styles.grid2}>
            <label>Focus della sessione
              <input type="text" maxLength={300} value={form.focus} onChange={e => set('focus', e.target.value)} placeholder="es. frenata T1, trail braking" />
            </label>
            <label>Setup / note auto
              <input type="text" value={form.setup_note} onChange={e => set('setup_note', e.target.value)} />
            </label>
            <label>Cosa ho capito
              <textarea rows={3} value={form.insight} onChange={e => set('insight', e.target.value)} />
            </label>
            <label>Prossima azione
              <textarea rows={3} value={form.next_action} onChange={e => set('next_action', e.target.value)} />
            </label>
          </div>

          {formError && <div className={styles.error}>{formError}</div>}
          <div className={styles.row}>
            <button type="submit" className={styles.primary} disabled={saveSession.isPending}>
              {saveSession.isPending ? 'Salvataggio…' : form.id ? 'Aggiorna sessione' : 'Salva sessione'}
            </button>
            {form.id && <button type="button" className={styles.ghost} onClick={() => setForm(emptyForm(week))}>Annulla modifica</button>}
          </div>
        </form>
      )}

      <section className={styles.card}>
        <div className={styles.cardTitle}>Progressi · {sim}</div>
        {progress.length === 0 ? (
          <div className={styles.note}>Nessuna sessione registrata per {sim}.</div>
        ) : (
          <>
            <div className={styles.table}>
              <div className={`${styles.tr} ${styles.th}`}>
                <span>Pista / auto</span><span>Sess.</span><span>Prima</span><span>Ultima</span><span>Δ</span><span>vs record squadra</span>
              </div>
              {progress.map(c => (
                <button type="button" key={comboKey(c)}
                  className={`${styles.tr} ${activeCombo && comboKey(activeCombo) === comboKey(c) ? styles.trActive : ''}`}
                  onClick={() => setSelectedCombo(comboKey(c))}>
                  <span>{formatTrack(c.track_id, tracks)}{c.car_id ? ` · ${formatCar(c.car_id, cars)}` : ''}</span>
                  <span>{c.count}</span>
                  <span>{formatLapMs(c.first_best_ms)}</span>
                  <span>{formatLapMs(c.last_best_ms)}</span>
                  <span className={c.delta_ms < 0 ? styles.good : c.delta_ms > 0 ? styles.bad : ''}>{fmtDelta(c.delta_ms)}</span>
                  <span>{refFor(c)?.ref_best_ms != null
                    ? `${gapPct(c.last_best_ms, refFor(c).ref_best_ms).toFixed(2)}%`
                    : '—'}</span>
                </button>
              ))}
            </div>
            {activeCombo && (
              <TrainingCharts
                key={comboKey(activeCombo)}
                sessions={activeCombo.sessions}
                reference={refFor(activeCombo)}
                targetPct={profile.target_pct}
              />
            )}
            {activeCombo && (
              <TrainingStints
                key={`stints-${comboKey(activeCombo)}`}
                sessions={activeCombo.sessions}
                lengthKm={tracks.find(t => t.track_id === activeCombo.track_id)?.length_km}
              />
            )}
          </>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.cardTitle}>Sessioni · {sim}</div>
        {sessions.length === 0 ? (
          <div className={styles.note}>Ancora nessuna sessione.</div>
        ) : sessions.map(s => (
          <div key={s.id} className={styles.session}>
            <div className={styles.sessionHead}>
              <strong>{formatDate(s.session_date)}</strong>
              <span>{formatTrack(s.track_id, tracks)}{s.car_id ? ` · ${formatCar(s.car_id, cars)}` : ''}</span>
              <span className={styles.muted}>{KIND_LABEL[s.kind] || s.kind}{s.plan_week ? ` · sett. ${s.plan_week}` : ''}</span>
            </div>
            <div className={styles.preview}>
              <span>Best {formatLapMs(s.best_ms)}</span>
              <span>Mediana top5 {formatLapMs(s.median5_ms)}</span>
              <span>σ {s.stdev10_ms != null ? `${(s.stdev10_ms / 1000).toFixed(3)}s` : '—'}</span>
              <span>{(s.laps_ms || []).length} giri · validi {s.valid_pct != null ? `${Number(s.valid_pct)}%` : '—'}</span>
            </div>
            {s.focus && <div><span className={styles.muted}>Focus:</span> {s.focus}</div>}
            {s.insight && <div><span className={styles.muted}>Capito:</span> {s.insight}</div>}
            {s.next_action && <div><span className={styles.muted}>Prossima:</span> {s.next_action}</div>}
            {s.setup_note && <div><span className={styles.muted}>Setup:</span> {s.setup_note}</div>}
            {!readOnly && (
              <div className={styles.row}>
                <button type="button" className={styles.ghost} onClick={() => { setForm(formFromSession(s)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Modifica</button>
                <button type="button" className={styles.ghost} onClick={() => handleDelete(s)}>Elimina</button>
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
