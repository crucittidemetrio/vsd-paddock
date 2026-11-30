import { Link } from 'react-router-dom';
import styles from './LoginPrompt.module.css';
import { withPrepositionA } from '../../utils/italian';

/**
 * Fallback standard per sezioni gated dentro pagine pubbliche.
 * Mostra messaggio + bottone "Accedi con Discord" che porta a /login.
 *
 * Props:
 *   feature  — descrizione di cosa è gated (es. "i report qualitativi")
 *   compact  — true per layout inline più piccolo
 *   title    — titolo del riquadro
 *   message  — testo completo, al posto della frase costruita da feature
 *   showLogin — false se l'utente ha già effettuato l'accesso
 */
export default function LoginPrompt({
  feature = 'questa sezione', compact = false, title = 'Accesso riservato', message, showLogin = true,
}) {
  return (
    <div className={`${styles.prompt} ${compact ? styles.compact : ''}`}>
      <div className={styles.icon}>🔒</div>
      <div className={styles.body}>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.message}>
          {message || `Per accedere ${withPrepositionA(feature)} effettua il login con il tuo account Discord.`}
        </p>
        {showLogin && (
          <Link to="/login" className={styles.button}>
            Accedi con Discord
          </Link>
        )}
      </div>
    </div>
  );
}
