import { findDsq } from '../../utils/dsq';

// Badge DSQ accanto al nome in classifica, come su SimGrid.
export default function DsqMark({ championship, row, className }) {
  const dsq = findDsq(championship, row);
  if (!dsq) return null;
  return (
    <span className={className} title={dsq.reason || 'Squalificato dal campionato'}>
      DSQ
    </span>
  );
}
