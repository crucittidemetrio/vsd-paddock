import { useMemo } from 'react';
import {
  Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { formatDate } from '../utils/format';
import { formatLapMs } from '../utils/trainingMetrics';
import { GOALS, batteryRows, importedSessions, lockZones, stintSummary } from '../utils/stintAnalysis';
import styles from './TrainingStints.module.css';

const fmt = (v, digits = 1) => (v == null ? '—' : Number(v).toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const AXIS = { fill: 'rgba(255,255,255,0.6)', fontSize: 13 };
const TOOLTIP = { background: '#0a0e17', border: '1px solid rgba(255,255,255,0.15)' };

const goalClass = (value, goal) => (value == null ? '' : value <= goal ? styles.ok : styles.todo);

function Goal({ label, value, unit, goal, digits = 1 }) {
  const reached = value != null && value <= goal;
  return (
    <div className={styles.goalCard}>
      <span className={styles.hint}>{label}</span>
      <strong className={goalClass(value, goal)}>{fmt(value, digits)}{value != null ? unit : ''}</strong>
      <span className={styles.hint}>
        Obiettivo {fmt(goal, digits)}{unit}{value == null ? '' : reached ? ' · raggiunto' : ''}
      </span>
    </div>
  );
}

/** Straight-line map of the lap: one row per session, a dot where the wheels lock. */
function LockMap({ zones, labels, lengthM }) {
  const W = 1000; const left = 110; const right = 20;
  const x = (m) => left + (Math.min(m, lengthM) / lengthM) * (W - left - right);
  const rowH = 56; const H = labels.length * rowH + 34;
  const max = Math.max(1, ...zones.flatMap((z) => z.rates.filter((r) => r != null)));
  const ticks = Array.from({ length: Math.floor(lengthM / 1000) + 1 }, (_, i) => i * 1000);
  return (
    <div className={styles.mapScroll}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.map} role="img"
        aria-label="Posizione dei bloccaggi lungo il giro. I valori sono nella tabella che segue.">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={6} y2={H - 26} className={styles.tick} />
            <text x={x(t)} y={H - 8} textAnchor="middle" className={styles.axisText}>{t === 0 ? 'Via' : `${t / 1000} km`}</text>
          </g>
        ))}
        {labels.map((label, i) => {
          const y = 6 + rowH * i + rowH / 2;
          return (
            <g key={label.key}>
              <text x={0} y={y + 5} className={label.latest ? styles.rowTextNow : styles.rowText}>{label.text}</text>
              <line x1={left} x2={W - right} y1={y} y2={y} className={styles.trackLine} />
              {zones.map((z) => (z.rates[label.index] ? (
                <circle key={z.from} cx={x(z.center)} cy={y} r={5 + 17 * Math.sqrt(z.rates[label.index] / max)}
                  className={label.latest ? styles.dotNow : styles.dot} />
              ) : null))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Analysis of the imported stints of one track/car combo. */
export default function TrainingStints({ sessions, lengthKm }) {
  const stints = useMemo(() => importedSessions(sessions), [sessions]);
  const rows = useMemo(() => stints.map(stintSummary), [stints]);
  // The map compares the latest stints that carry the lock-ups file.
  const mapped = useMemo(() => stints.filter((s) => s.telemetry.has_locks).slice(-3), [stints]);
  const zones = useMemo(() => lockZones(mapped), [mapped]);
  const last = rows[rows.length - 1];
  const battery = useMemo(() => (stints.length ? batteryRows(stints[stints.length - 1]) : []), [stints]);
  if (!last) return null;

  const labels = mapped.map((s, index) => ({
    key: s.id, index, latest: index === mapped.length - 1,
    text: `${formatDate(s.session_date)}`,
  }));
  const lengthM = Math.max((Number(lengthKm) || 0) * 1000, ...zones.map((z) => z.to), 1000);
  const now = mapped.length - 1;
  const before = mapped.length > 1 ? now - 1 : null;
  const worst = [...zones].filter((z) => z.rates[now] > 0).sort((a, b) => b.rates[now] - a.rates[now])[0];
  const ranked = [...zones].sort((a, b) => (b.rates[now] || 0) - (a.rates[now] || 0));

  return (
    <div className={styles.wrap}>
      <div className={styles.goals}>
        <Goal label="Staccate con bloccaggio, al giro" value={last.locks_per_lap} unit="" goal={GOALS.locksPerLap} />
        <Goal label="Giro tipico rispetto al migliore" value={last.gap_s} unit=" s" goal={GOALS.gapToBestS} />
        <div className={styles.goalCard}>
          <span className={styles.hint}>Batteria nello stint</span>
          <strong className={!last.hybrid ? '' : last.soc_min >= GOALS.socLow && last.soc_max <= GOALS.socHigh ? styles.ok : styles.todo}>
            {last.hybrid ? `${fmt(last.soc_min, 0)}–${fmt(last.soc_max, 0)}%` : 'Non ibrida'}
          </strong>
          <span className={styles.hint}>Obiettivo {GOALS.socLow}–{GOALS.socHigh}%, esclusi i primi due giri</span>
        </div>
      </div>

      <div className={styles.block}>
        <div className={styles.blockTitle}>Dove blocchi</div>
        {mapped.length === 0 ? (
          <div className={styles.hint}>Per vedere la mappa importa anche il file _bloccaggi.csv.</div>
        ) : zones.length === 0 ? (
          <div className={styles.hint}>Nessun bloccaggio registrato negli ultimi stint.</div>
        ) : (
          <>
            {worst && (
              <div className={styles.lead}>
                La staccata su cui lavorare è a {worst.center} m dal via: blocchi in {fmt(worst.rates[now], 0)} giri su 10.
              </div>
            )}
            <LockMap zones={zones} labels={labels} lengthM={lengthM} />
          </>
        )}
      </div>

      <div className={styles.pair}>
        {zones.length > 0 && (
          <div className={styles.block}>
            <div className={styles.blockTitle}>Staccate, dalla peggiore</div>
            <div className={styles.tableScroll}>
              <table className={styles.data}>
                <thead>
                  <tr>
                    <th>Staccata</th><th>Ogni 10 giri</th>{before != null && <th>Stint prima</th>}
                    <th>Velocità</th><th>Freno</th><th>Asse</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((z) => {
                    const delta = before != null && z.rates[before] != null ? z.rates[now] - z.rates[before] : null;
                    return (
                      <tr key={z.from}>
                        <td>{z.center} m</td>
                        <td className={delta == null || Math.abs(delta) < 0.5 ? '' : delta < 0 ? styles.ok : styles.todo}>{fmt(z.rates[now])}</td>
                        {before != null && <td>{fmt(z.rates[before])}</td>}
                        <td>{z.kmh} km/h</td>
                        <td>{z.brake}%</td>
                        <td>{z.rear === 0 ? 'Anteriore' : z.front === 0 ? 'Posteriore' : 'Entrambi'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className={styles.hint}>
              Velocità e pressione del freno sono quelle al momento del bloccaggio. Più bloccaggi nella stessa staccata contano uno.
            </div>
          </div>
        )}

        {last.hybrid && battery.length > 1 && (
          <div className={styles.block}>
            <div className={styles.blockTitle}>Batteria giro per giro, ultimo stint</div>
            <ResponsiveContainer width="100%" height={320}>
              <ComposedChart data={battery} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <ReferenceArea y1={GOALS.socLow} y2={GOALS.socHigh} fill="#3b8bff" fillOpacity={0.1} />
                <XAxis dataKey="lap" tick={AXIS} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={AXIS} unit="%" />
                <Tooltip contentStyle={TOOLTIP} labelFormatter={(l) => `Giro ${l}`}
                  formatter={(v, name) => (Array.isArray(v) ? [`${fmt(v[0], 0)}–${fmt(v[1], 0)}%`, name] : [name === 'Mappa' ? v : `${fmt(v, 0)}%`, name])} />
                <Area dataKey="range" name="Minimo e massimo" stroke="none" fill="#00d4ff" fillOpacity={0.18} isAnimationActive={false} />
                <Line dataKey="end" name="A fine giro" stroke="#00d4ff" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className={styles.pair}>
        <div className={styles.block}>
          <div className={styles.blockTitle}>Scheda auto e pista, dai tuoi stint</div>
          <dl className={styles.sheet}>
            <div><dt>NRG al giro</dt><dd>{fmt(last.nrg, 2)}%</dd></div>
            <div><dt>Giri con NRG pieno</dt><dd>{last.nrg_laps ?? '—'}</dd></div>
            <div><dt>Benzina al giro</dt><dd>{fmt(last.fuel, 2)} l</dd></div>
            <div><dt>Mappa più usata</dt><dd>{last.hybrid ? last.map ?? '—' : '—'}</dd></div>
            <div><dt>Bias anteriore</dt><dd>{fmt(last.bias)}%</dd></div>
            <div><dt>TC</dt><dd>{last.tc ?? '—'}</dd></div>
            <div><dt>Asfalto</dt><dd>{fmt(last.track_temp, 0)} °C{last.wet > 5 ? ', bagnato' : ''}</dd></div>
          </dl>
          <div className={styles.hint}>Valori dell’ultimo stint, {formatDate(last.date)}.</div>
        </div>

        {rows.length > 1 && (
          <div className={styles.block}>
            <div className={styles.blockTitle}>Andamento</div>
            <div className={styles.tableScroll}>
              <table className={styles.data}>
                <thead><tr><th>Data</th><th>Giri</th><th>Migliore</th><th>Tipico</th><th>Scarto</th><th>Blocc./giro</th><th>Batteria</th></tr></thead>
                <tbody>
                  {[...rows].reverse().map((r) => (
                    <tr key={r.id}>
                      <td>{formatDate(r.date)}</td>
                      <td>{r.laps}</td>
                      <td>{formatLapMs(r.best_ms)}</td>
                      <td>{formatLapMs(r.typical_ms)}</td>
                      <td className={goalClass(r.gap_s, GOALS.gapToBestS)}>{fmt(r.gap_s)} s</td>
                      <td className={goalClass(r.locks_per_lap, GOALS.locksPerLap)}>{fmt(r.locks_per_lap)}</td>
                      <td>{r.hybrid ? `${fmt(r.soc_min, 0)}–${fmt(r.soc_max, 0)}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
