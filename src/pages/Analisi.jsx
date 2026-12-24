import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import RequireTier from '../components/auth/RequireTier';
import LoginPrompt from '../components/auth/LoginPrompt';
import { useAuth } from '../hooks/useAuth';
import styles from './Analisi.module.css';

// "Il mio passo" (24/12/2026): un'unica pagina al posto di Analisi di Passo,
// Confronto piloti e Allenamento, che si sovrapponevano. Le tre viste
// restano le stesse (componenti invariati, con `embedded` per non ripetere
// il titolo); i vecchi indirizzi portano qui sulla vista giusta.
const PaceAnalysis = lazy(() => import('./PaceAnalysis'));
const Compare = lazy(() => import('./Compare'));
const Training = lazy(() => import('./Training'));

const VIEWS = [
  { key: 'passo', label: 'Passo gara', hint: 'Giro per giro di una sessione: costanza, settori, gomme e carburante.', pilot: true, C: PaceAnalysis, feature: "l'analisi del passo" },
  { key: 'allenamento', label: 'Allenamento', hint: 'I tuoi progressi in allenamento, simulatore per simulatore.', pilot: true, C: Training, feature: "l'allenamento" },
  { key: 'confronto', label: 'Confronto piloti', hint: 'Due piloti a confronto: risultati, best lap, costanza e merito.', pilot: false, C: Compare },
];

export default function Analisi() {
  const [params, setParams] = useSearchParams();
  const { isVsdPilot } = useAuth();
  const fallbackKey = isVsdPilot ? 'passo' : 'confronto';
  const view = VIEWS.find(v => v.key === params.get('vista')) || VIEWS.find(v => v.key === fallbackKey) || VIEWS[0];
  const select = key => {
    const p = new URLSearchParams();
    p.set('vista', key);
    setParams(p, { replace: true });
  };
  const body = <Suspense fallback={<p className={styles.loading}>Caricamento…</p>}><view.C embedded /></Suspense>;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.eyebrow}>PRESTAZIONI</div>
        <h1 className={styles.title}>Il mio passo</h1>
        <nav className={styles.tabs} role="tablist" aria-label="Viste di analisi">
          {VIEWS.map(v => (
            <button key={v.key} role="tab" aria-selected={v.key === view.key}
              className={v.key === view.key ? styles.tabOn : styles.tab} onClick={() => select(v.key)}>
              {v.label}
            </button>
          ))}
        </nav>
        <p className={styles.hint}>{view.hint}</p>
      </header>
      {view.pilot
        ? <RequireTier minTier="pilot_vsd" fallback={<LoginPrompt feature={view.feature} />}>{body}</RequireTier>
        : body}
    </div>
  );
}
