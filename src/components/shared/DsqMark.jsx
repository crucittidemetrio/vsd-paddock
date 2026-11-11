// Badge DSQ stile SimGrid: iscrizione squalificata a livello campionato
// (es. pilota che ha abbandonato il campionato). Fonte:
// championships.disqualified_keys = [{ driver_key, car_class, reason }],
// driver_key = driver_code VSD (es. "VSD020") o nome esterno.
export function findDsq(championship, row) {
  const list = Array.isArray(championship?.disqualified_keys) ? championship.disqualified_keys : [];
  if (!list.length || !row) return null;
  const keys = [row.driver_id, row.driver_name_external, row.display_name].filter(Boolean);
  return list.find(d => keys.includes(d.driver_key) && (!d.car_class || d.car_class === row.car_class)) || null;
}

export default function DsqMark({ championship, row, className }) {
  const dsq = findDsq(championship, row);
  if (!dsq) return null;
  return (
    <span className={className} title={dsq.reason || 'Squalificato dal campionato'}>
      DSQ
    </span>
  );
}
