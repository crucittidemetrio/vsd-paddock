import { findDsq } from '../../utils/dsq';

// Stato iscrizione accanto al nome in classifica:
// - RIT (grigio): ritirato dal campionato o mai partito — fatto amministrativo;
// - DSQ (rosso): squalifica disciplinare (scala penalità del regolamento).
// Su SimGrid entrambi i casi risultano "Disqualified": qui li distinguiamo.
export default function DsqMark({ championship, row, className }) {
  const entry = findDsq(championship, row);
  if (!entry) return null;
  const isRit = (entry.status || 'DSQ') === 'RIT';
  return (
    <span
      className={className}
      title={entry.reason || (isRit ? 'Ritirato dal campionato' : 'Squalificato dal campionato')}
      style={isRit ? { background: 'var(--text-muted, #6b7280)' } : undefined}
    >
      {isRit ? 'RIT' : 'DSQ'}
    </span>
  );
}
