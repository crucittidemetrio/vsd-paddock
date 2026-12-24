import { HYPERCAR_PROGRAM, phaseForWeek } from '../content/hypercarProgram';
import styles from './TrainingStints.module.css';

/** The 12-week Hypercar programme; the current phase is open. */
export default function HypercarProgram({ week }) {
  const current = phaseForWeek(week);
  return (
    <details className={styles.program}>
      <summary>
        <span className={styles.programTitle}>Programma Hypercar</span>
        <span className={styles.hint}>
          {current ? `Settimana ${week}: ${current.title.toLowerCase()}` : 'Imposta l’inizio del piano per vedere la fase'}
        </span>
      </summary>
      <div className={styles.phases}>
        {HYPERCAR_PROGRAM.map((p) => (
          <div key={p.from} className={`${styles.phase} ${p === current ? styles.phaseActive : ''}`}>
            <strong>Settimane {p.from}–{p.to} · {p.title}</strong>
            <p>{p.focus}</p>
            <ul>{p.sessions.map((s) => <li key={s}>{s}</li>)}</ul>
            <span className={styles.goal}>Obiettivo: {p.goal}</span>
          </div>
        ))}
      </div>
    </details>
  );
}
