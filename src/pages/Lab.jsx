import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import { SOCIAL_LINKS } from '../utils/constants';
import { LAB_CATEGORIES, fmtLabDate, getPublishedArticles, getComingArticles } from '../content/lab';
import styles from './Lab.module.css';

// VSD Lab (19/12/2026), Phase 0: public index of the Lab section.
// Discussion happens on Discord, this page keeps what is worth keeping.
// No login required: tools that use team data will live in the
// reserved area, not here.

export default function Lab() {
  usePageMeta({
    title: 'VSD Lab — AI e sim racing | VSD Paddock',
    description:
      "VSD Lab: come un team italiano di sim racing usa l'intelligenza artificiale per strategia, dati, gestione del team e contenuti.",
  });

  const published = getPublishedArticles();
  const coming = getComingArticles();

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.eyebrow}>VSD Lab</div>
        <h1 className={styles.title}>AI applicata al sim racing</h1>
        <p className={styles.sub}>
          Strumenti di intelligenza artificiale per correre meglio: strategia, dati, gestione del
          team, contenuti. Qui trovi le guide; la discussione è nel Discord VSD.
        </p>
        <div className={styles.actions}>
          <a
            className={styles.primaryBtn}
            href={SOCIAL_LINKS.DISCORD}
            target="_blank"
            rel="noopener noreferrer"
          >
            Entra nel Discord
          </a>
          <Link className={styles.ghostBtn} to="/lab/cos-e-vsd-lab">
            Come funziona
          </Link>
        </div>
      </header>

      <section aria-labelledby="lab-published">
        <h2 id="lab-published" className={styles.sectionTitle}>Guide</h2>
        {published.length === 0 ? (
          <p className={styles.muted}>Nessuna guida pubblicata per ora.</p>
        ) : (
          <div className={styles.grid}>
            {published.map(a => (
              <Link key={a.slug} to={`/lab/${a.slug}`} className={styles.card}>
                <div className={styles.cardMeta}>
                  <span className={styles.pill}>{LAB_CATEGORIES[a.category] || a.category}</span>
                  {fmtLabDate(a.date) && <span>{fmtLabDate(a.date)}</span>}
                </div>
                <h3 className={styles.cardTitle}>{a.title}</h3>
                <p className={styles.cardSummary}>{a.summary}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {coming.length > 0 && (
        <section aria-labelledby="lab-coming">
          <h2 id="lab-coming" className={styles.sectionTitle}>In arrivo</h2>
          <ul className={styles.comingList}>
            {coming.map(a => (
              <li key={a.slug} className={styles.comingItem}>
                <span className={styles.pill}>{LAB_CATEGORIES[a.category] || a.category}</span>
                <span className={styles.comingTitle}>{a.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
