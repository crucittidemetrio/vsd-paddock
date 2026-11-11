// Correzione punti (PA) accanto al totale, come la colonna PA di SimGrid:
// es. Tuveri "27 −6" = 33 punti di gara − 6 per non classificato (art. 7.3).
// Il tooltip riporta round e motivazione di ogni correzione.
export default function AdjMark({ adjustments, className }) {
  if (!Array.isArray(adjustments) || adjustments.length === 0) return null;
  const total = adjustments.reduce((sum, a) => sum + (Number(a.delta) || 0), 0);
  if (!total) return null;
  const title = adjustments
    .map(a => `${a.delta > 0 ? '+' : ''}${a.delta} pt${a.reason ? ' — ' + a.reason : ''}`)
    .join('\n');
  return (
    <span className={className} title={title} style={{ color: total < 0 ? 'var(--color-danger)' : 'var(--vsd-cyan)' }}>
      {total > 0 ? '+' : '−'}{Math.abs(total)}
    </span>
  );
}
