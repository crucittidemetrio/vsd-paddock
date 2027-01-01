import { useQuery } from '@tanstack/react-query';
import { getSupabaseClient } from '../../api/supabaseClient';
import { formatLapMs } from '../../utils/trainingMetrics';
import styles from './WeeklyPlanCard.module.css';

// Piano della settimana (01/01/2027): calcolato dal database
// (training_weekly_plan) dalla prossima gara o dall'ultima pista allenata.
// Lo stesso piano arriva il lunedì in DM su Discord.
const CONS_LABEL = { ottima: 'Costanza ottima', buona: 'Costanza buona', 'da migliorare': 'Costanza da migliorare' };

export default function WeeklyPlanCard() {
  const q = useQuery({
    queryKey: ['trainingWeeklyPlan'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc('training_weekly_plan');
      if (error) throw error;
      return data;
    },
  });
  if (q.isLoading || q.error || !q.data) return null;
  const p = q.data;
  const where = p.race
    ? `${p.race.name} · ${new Date(p.race.date).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}`
    : p.track_name ? `${p.track_name} · ultima pista allenata` : null;
  const ls = p.last_session;

  return (
    <section className={styles.card} aria-label="Piano della settimana">
      <header className={styles.head}>
        <div>
          <div className={styles.kicker}>Piano della settimana</div>
          {where && <h2 className={styles.title}>{where}</h2>}
        </div>
        {p.consistency && <span className={`${styles.badge} ${styles['c_' + p.consistency.replace(' ', '_')]}`}>{CONS_LABEL[p.consistency]}</span>}
      </header>

      {(p.my_best_ms || p.target_ms) && (
        <div className={styles.stats}>
          {p.my_best_ms && <div><span>Il tuo best</span><b>{formatLapMs(p.my_best_ms)}</b></div>}
          {p.target_ms && <div className={styles.target}><span>Obiettivo</span><b>{formatLapMs(p.target_ms)}</b></div>}
          {p.ideal_ms && <div><span>Giro ideale (settori migliori)</span><b>{formatLapMs(p.ideal_ms)}</b></div>}
          {p.ref_ms && <div><span>Riferimento · {p.ref_name}</span><b>{formatLapMs(p.ref_ms)}</b></div>}
          {p.gap_pct > 0 && <div><span>Distacco</span><b>+{p.gap_pct}%</b></div>}
          {ls?.stdev10_ms != null && <div><span>Scarto medio (10 giri)</span><b>±{(ls.stdev10_ms / 1000).toFixed(2)} s</b></div>}
        </div>
      )}

      {Array.isArray(p.sector_gain_ms) && p.sector_gain_ms.some(g => g > 0) && (
        <div className={styles.sectors} aria-label="Tempo recuperabile per settore">
          {p.sector_gain_ms.map((g, i) => (
            <div key={i} className={i + 1 === p.worst_sector ? styles.sectorWorst : styles.sector}>
              <span>S{i + 1}</span><b>{g > 0 ? `−${(g / 1000).toFixed(2)} s` : '✓'}</b>
            </div>
          ))}
        </div>
      )}

      <ol className={styles.tasks}>
        {(p.tasks || []).map((t, i) => (
          <li key={i}><strong>{t.title}</strong><span>{t.detail}</span></li>
        ))}
      </ol>
      <p className={styles.foot}>Si aggiorna da solo con i tuoi tempi e le sessioni registrate. Ogni lunedì lo ricevi anche in privato su Discord.</p>
    </section>
  );
}
