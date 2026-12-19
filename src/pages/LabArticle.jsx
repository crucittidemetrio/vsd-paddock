import { Link, useParams } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import SimpleMarkdown from '../components/shared/SimpleMarkdown';
import EmptyState from '../components/shared/EmptyState';
import { SOCIAL_LINKS } from '../utils/constants';
import { LAB_CATEGORIES, fmtLabDate, getArticleBySlug } from '../content/lab';
import styles from './Lab.module.css';

// VSD Lab (19/12/2026): single published article. Unknown or not yet
// published slugs show a "not found" state instead of an empty page.

export default function LabArticle() {
  const { slug } = useParams();
  const article = getArticleBySlug(slug);

  usePageMeta(article ? {
    title: `${article.title} | VSD Lab`,
    description: article.summary,
  } : { title: 'Guida non trovata | VSD Lab' });

  if (!article) {
    return (
      <div className={styles.container}>
        <EmptyState
          title="Guida non trovata"
          text="La guida che cerchi non esiste o non è ancora pubblicata."
          cta={<Link to="/lab" className={styles.backLink}>← Torna a VSD Lab</Link>}
        />
      </div>
    );
  }

  return (
    <article className={styles.container}>
      <p className={styles.backRow}>
        <Link to="/lab" className={styles.backLink}>← VSD Lab</Link>
      </p>
      <header className={styles.header}>
        <div className={styles.cardMeta}>
          <span className={styles.pill}>{LAB_CATEGORIES[article.category] || article.category}</span>
          {fmtLabDate(article.date) && <span>{fmtLabDate(article.date)}</span>}
        </div>
        <h1 className={styles.title}>{article.title}</h1>
        <p className={styles.sub}>{article.summary}</p>
      </header>

      <SimpleMarkdown text={article.body} className={styles.prose} />

      <aside className={styles.discussBox}>
        <p>Domande o idee su questa guida? Se ne parla nel Discord VSD, categoria Lab.</p>
        <a
          className={styles.primaryBtn}
          href={SOCIAL_LINKS.DISCORD}
          target="_blank"
          rel="noopener noreferrer"
        >
          Entra nel Discord
        </a>
      </aside>
    </article>
  );
}
