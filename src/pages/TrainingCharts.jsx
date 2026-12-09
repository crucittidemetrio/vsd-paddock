import { useMemo, useState } from 'react';
import {
  CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  buildTrend, formatLapMs, lapDomain, sessionLabels, sessionLapRows, sortedOverlay, targetMs,
} from '../utils/trainingMetrics';
import styles from './TrainingCharts.module.css';

const COLORS = {
  best: '#00d4ff',
  median: '#ffbf3f',
  record: '#ef3340',
  pb: '#3ddc84',
  target: '#b388ff',
  muted: 'rgba(255,255,255,0.5)',
};
// Oldest -> newest: older sessions fade, the latest one is solid.
const OVERLAY_COLORS = ['rgba(255,255,255,0.35)', 'rgba(255,191,63,0.6)', 'rgba(0,212,255,0.65)', '#00d4ff'];

const AXIS = { fill: COLORS.muted, fontSize: 11 };
const TOOLTIP = { background: '#0a0e17', border: '1px solid rgba(255,255,255,0.15)' };
const MARGIN = { top: 8, right: 16, bottom: 0, left: 0 };

const fmtSec = (ms) => `${(Math.abs(ms) / 1000).toFixed(3)}s`;
const fmtPct = (v) => (v == null ? '—' : `${v.toFixed(2)}%`);

function Card({ title, hint, children }) {
  return (
    <div className={styles.chartCard}>
      <div className={styles.chartTitle}>{title}</div>
      {hint && <div className={styles.hint}>{hint}</div>}
      {children}
    </div>
  );
}

/** Reference lines shared by the lap-time charts. */
function lapRefLines({ ref, own, target }) {
  const out = [];
  if (ref != null) out.push(<ReferenceLine key="ref" y={ref} stroke={COLORS.record} strokeDasharray="6 4" label={{ value: 'Record', fill: COLORS.record, fontSize: 10, position: 'insideTopRight' }} />);
  if (target != null) out.push(<ReferenceLine key="target" y={target} stroke={COLORS.target} strokeDasharray="2 4" label={{ value: 'Obiettivo', fill: COLORS.target, fontSize: 10, position: 'insideBottomRight' }} />);
  if (own != null) out.push(<ReferenceLine key="own" y={own} stroke={COLORS.pb} strokeDasharray="4 3" label={{ value: 'PB', fill: COLORS.pb, fontSize: 10, position: 'insideBottomLeft' }} />);
  return out;
}

/**
 * Charts for one (sim, track, car) combo.
 *  - sessions: the combo's sessions (any order)
 *  - reference: { ref_best_ms, ref_best_display, ref_driver_name, own_best_ms } or null
 *  - targetPct: gap goal in percent, or null
 */
export default function TrainingCharts({ sessions, reference, targetPct }) {
  const refMs = reference?.ref_best_ms ?? null;
  const ownMs = reference?.own_best_ms ?? null;
  const goalMs = targetMs(refMs, targetPct);
  const hasTarget = targetPct != null && targetPct !== '' && Number.isFinite(Number(targetPct));

  const trend = useMemo(() => buildTrend(sessions, refMs), [sessions, refMs]);
  const ordered = useMemo(() => [...sessions].sort((a, b) =>
    String(a.session_date).localeCompare(String(b.session_date)) || String(a.created_at || '').localeCompare(String(b.created_at || ''))), [sessions]);
  const orderedLabels = useMemo(() => sessionLabels(ordered), [ordered]);
  const overlay = useMemo(() => sortedOverlay(ordered), [ordered]);

  const [pickedId, setPickedId] = useState('');
  const picked = ordered.find(s => s.id === pickedId) || ordered[ordered.length - 1] || null;
  const lapRows = useMemo(() => sessionLapRows(picked), [picked]);

  if (!ordered.length) return null;
  const last = trend[trend.length - 1];
  const first = trend[0];
  const lapValues = [
    ...trend.flatMap(t => [t.best, t.median5]), refMs, ownMs, goalMs,
  ];
  const multi = trend.length > 1;

  return (
    <div className={styles.wrap}>
      <div className={styles.kpis}>
        <div><span>Best attuale</span><strong>{formatLapMs(last.best)}</strong></div>
        <div>
          <span>Record squadra{reference?.ref_driver_name ? ` · ${reference.ref_driver_name}` : ''}</span>
          <strong>{refMs != null ? formatLapMs(refMs) : '—'}</strong>
        </div>
        <div><span>PB personale (gare incluse)</span><strong>{ownMs != null ? formatLapMs(ownMs) : '—'}</strong></div>
        <div><span>Gap dal record</span><strong>{fmtPct(last.gapBest)}</strong></div>
        <div>
          <span>Obiettivo</span>
          <strong>{hasTarget ? `≤ ${Number(targetPct)}%${goalMs != null ? ` · ${formatLapMs(goalMs)}` : ''}` : '—'}</strong>
        </div>
        {multi && last.best != null && first.best != null && (
          <div>
            <span>Da prima sessione</span>
            <strong className={last.best <= first.best ? styles.good : styles.bad}>
              {last.best <= first.best ? '−' : '+'}{fmtSec(last.best - first.best)}
            </strong>
          </div>
        )}
      </div>
      {refMs == null && (
        <div className={styles.hint}>Nessun record squadra per questa pista/auto: i grafici mostrano solo i tuoi progressi.</div>
      )}

      <Card title="Andamento tra sessioni" hint="Best e mediana dei 5 migliori giri, con record squadra, PB e obiettivo.">
        <ResponsiveContainer width="100%" height={230}>
          <LineChart data={trend} margin={MARGIN}>
            <CartesianGrid stroke="rgba(255,255,255,0.08)" />
            <XAxis dataKey="label" tick={AXIS} />
            <YAxis domain={lapDomain(lapValues)} tickFormatter={formatLapMs} tick={AXIS} width={70} />
            <Tooltip formatter={(v) => formatLapMs(v)} contentStyle={TOOLTIP} />
            {lapRefLines({ ref: refMs, own: ownMs, target: goalMs })}
            <Line type="monotone" dataKey="best" name="Best" stroke={COLORS.best} dot connectNulls />
            <Line type="monotone" dataKey="median5" name="Mediana top5" stroke={COLORS.median} dot strokeDasharray="4 3" connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      {refMs != null && (
        <Card title="Gap dal record squadra (%)" hint="Scende verso lo 0: l'obiettivo del piano è la linea viola.">
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={trend} margin={MARGIN}>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="label" tick={AXIS} />
              <YAxis domain={[0, 'auto']} tickFormatter={(v) => `${v.toFixed(1)}%`} tick={AXIS} width={52} />
              <Tooltip formatter={(v) => fmtPct(v)} contentStyle={TOOLTIP} />
              {hasTarget && <ReferenceLine y={Number(targetPct)} stroke={COLORS.target} strokeDasharray="2 4" label={{ value: 'Obiettivo', fill: COLORS.target, fontSize: 10, position: 'insideTopRight' }} />}
              <Line type="monotone" dataKey="gapBest" name="Gap best" stroke={COLORS.best} dot connectNulls />
              <Line type="monotone" dataKey="gapMedian5" name="Gap mediana top5" stroke={COLORS.median} dot strokeDasharray="4 3" connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {overlay.series.length > 0 && overlay.rows.length > 1 && (
        <Card title="Ritmo dei giri migliori" hint="I 10 giri più veloci di ogni sessione, dal migliore al decimo. Se tutta la curva scende, il ritmo è migliorato davvero, non solo il best.">
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={overlay.rows} margin={MARGIN}>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="rank" tick={AXIS} label={{ value: 'giro (dal più veloce)', fill: COLORS.muted, fontSize: 10, position: 'insideBottom', offset: -2 }} height={34} />
              <YAxis
                domain={lapDomain([
                  ...overlay.rows.flatMap(r => overlay.series.map(s => r[s.key])), refMs, goalMs,
                ])}
                tickFormatter={formatLapMs} tick={AXIS} width={70}
              />
              <Tooltip formatter={(v) => formatLapMs(v)} labelFormatter={(r) => `Giro n. ${r}`} contentStyle={TOOLTIP} />
              {lapRefLines({ ref: refMs, own: null, target: goalMs })}
              {overlay.series.map((s, i) => (
                <Line
                  key={s.key} type="monotone" dataKey={s.key} name={s.label}
                  stroke={OVERLAY_COLORS[OVERLAY_COLORS.length - overlay.series.length + i]}
                  strokeWidth={i === overlay.series.length - 1 ? 2.5 : 1.5} dot={i === overlay.series.length - 1} connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <div className={styles.legend}>
            {overlay.series.map((s, i) => (
              <span key={s.key} style={{ color: OVERLAY_COLORS[OVERLAY_COLORS.length - overlay.series.length + i] }}>● {s.label}</span>
            ))}
          </div>
        </Card>
      )}

      <Card title="Dentro la sessione" hint="Giri validi nell'ordine in cui li hai inseriti. Il punto verde è il best; i giri non validi non compaiono.">
        <label className={styles.picker}>
          Sessione
          <select value={picked?.id || ''} onChange={e => setPickedId(e.target.value)}>
            {ordered.map((s, i) => (
              <option key={s.id} value={s.id}>{orderedLabels[i]} · best {formatLapMs(s.best_ms)}</option>
            ))}
          </select>
        </label>
        {lapRows.length > 1 ? (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={lapRows} margin={MARGIN}>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="lap" tick={AXIS} />
              <YAxis domain={lapDomain([...lapRows.map(r => r.ms), refMs, ownMs, goalMs])} tickFormatter={formatLapMs} tick={AXIS} width={70} />
              <Tooltip formatter={(v) => formatLapMs(v)} labelFormatter={(l) => `Giro valido n. ${l}`} contentStyle={TOOLTIP} />
              {lapRefLines({ ref: refMs, own: ownMs, target: goalMs })}
              <Line
                type="monotone" dataKey="ms" name="Tempo" stroke={COLORS.best}
                dot={({ cx, cy, payload, index }) => (
                  <circle key={index} cx={cx} cy={cy} r={payload.isBest ? 6 : 3.5}
                    fill={payload.isBest ? COLORS.pb : COLORS.best} stroke="#0a0e17" />
                )}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className={styles.hint}>Servono almeno 2 giri validi per il grafico.</div>
        )}
      </Card>

      {multi && (
        <Card title="Costanza e qualità" hint="σ dei 10 migliori giri (soglia 0,6 s, 0,4 s da sett. 9) e % di giri validi (minimo 85%).">
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={trend} margin={{ ...MARGIN, right: 8 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="label" tick={AXIS} />
              <YAxis yAxisId="sigma" orientation="left" domain={[0, 'auto']} tickFormatter={(v) => `${v.toFixed(1)}s`} tick={AXIS} width={44} />
              <YAxis yAxisId="valid" orientation="right" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={AXIS} width={44} />
              <Tooltip formatter={(v, name) => (name === 'σ top10' ? `${Number(v).toFixed(3)}s` : `${v}%`)} contentStyle={TOOLTIP} />
              <ReferenceLine yAxisId="valid" y={85} stroke={COLORS.pb} strokeDasharray="4 3" />
              <ReferenceLine yAxisId="sigma" y={0.6} stroke={COLORS.median} strokeDasharray="4 3" />
              <Line yAxisId="sigma" type="monotone" dataKey="sigma" name="σ top10" stroke={COLORS.median} dot connectNulls />
              <Line yAxisId="valid" type="monotone" dataKey="validPct" name="Giri validi" stroke={COLORS.pb} dot connectNulls />
            </LineChart>
          </ResponsiveContainer>
          <div className={styles.legend}>
            <span style={{ color: COLORS.median }}>● σ top10 (asse sinistro)</span>
            <span style={{ color: COLORS.pb }}>● Giri validi (asse destro)</span>
          </div>
        </Card>
      )}
    </div>
  );
}
