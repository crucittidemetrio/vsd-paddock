import { useQuery } from '@tanstack/react-query';
import { getSupabaseClient } from '../../api/supabaseClient';
import { useAuth } from '../../hooks/useAuth';

// Rapporto post-gara personale (19/12/2026): visibile solo al pilota che
// ha corso, con i suoi numeri e il confronto con la gara precedente.

const lap = ms => {
  if (!ms) return '—';
  const m = Math.floor(ms / 60000), s = ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
};
const gap = ms => (ms == null ? null : `+${(ms / 1000).toFixed(1)}s`);

export default function MyRaceReport({ raceId }) {
  const { isAuthenticated } = useAuth();
  const q = useQuery({
    queryKey: ['myRaceReport', raceId],
    enabled: !!raceId && isAuthenticated,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc('driver_race_report', { p_race_id: raceId });
      if (error) throw error;
      return data;
    },
  });
  const r = q.data;
  if (!r) return null;

  const notes = [];
  if (r.dns) notes.push('Non sei partito in questa gara.');
  else if (r.dnf) notes.push(`Ritirato dopo ${r.laps} giri.`);
  if (r.gap_best_pct != null) {
    notes.push(r.gap_best_pct <= 0.3 ? 'Passo da vertice: il tuo giro migliore è a ridosso del più veloce di classe.'
      : r.gap_best_pct <= 1 ? 'Passo competitivo: meno dell’1% dal più veloce di classe.'
      : `Margine sul giro secco: ${r.gap_best_pct}% dal più veloce di classe.`);
  }
  if (r.previous?.gap_best_pct != null && r.gap_best_pct != null) {
    const d = (r.previous.gap_best_pct - r.gap_best_pct).toFixed(2);
    notes.push(d > 0 ? `Rispetto a ${r.previous.race} hai recuperato ${d} punti percentuali sul giro migliore.` : `Rispetto a ${r.previous.race} il distacco sul giro migliore è cresciuto di ${Math.abs(d)} punti percentuali.`);
  }
  if (r.previous?.position && r.position && !r.dnf && !r.dns) {
    const d = r.previous.position - r.position;
    if (d !== 0) notes.push(d > 0 ? `Hai guadagnato ${d} posizioni rispetto alla gara precedente.` : `Hai perso ${-d} posizioni rispetto alla gara precedente.`);
  }

  const cell = (label, value, sub) => (
    <div style={{ background: 'var(--vsd-bg)', border: '1px solid var(--color-border)', borderRadius: 10, padding: '10px 14px', minWidth: 120 }}>
      <div style={{ fontSize: '.7rem', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--color-text-muted)' }}>{label}</div>
      <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--color-text)' }}>{value}</div>
      {sub && <div style={{ fontSize: '.75rem', color: 'var(--color-text-muted)' }}>{sub}</div>}
    </div>
  );

  return (
    <section className="rd-section" style={{ borderLeft: '3px solid var(--vsd-cyan)' }}>
      <h2 className="rd-section-title">📊 La tua gara</h2>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '10px 0' }}>
        {cell('Posizione', r.dns ? 'DNS' : r.dnf ? 'DNF' : `P${r.position}`, `${r.class} · ${r.class_size} in classe`)}
        {cell('Punti', r.points ?? 0)}
        {cell('Giro migliore', lap(r.best_lap_ms), r.class_best_ms ? `migliore di classe ${lap(r.class_best_ms)}` : null)}
        {cell('Distacco', r.laps_down > 0 ? `${r.laps_down} giri` : (gap(r.gap_winner_ms) || '—'), 'dal vincitore di classe')}
        {r.incidents != null && cell('Incidenti', r.incidents)}
      </div>
      {notes.length > 0 && (
        <ul style={{ margin: '6px 0 0', paddingLeft: '1.1em', color: 'var(--color-text-muted)' }}>
          {notes.map((n, i) => <li key={i}>{n}</li>)}
        </ul>
      )}
      <p style={{ fontSize: '.75rem', color: 'var(--color-text-dim)', marginTop: 8 }}>Visibile solo a te.</p>
    </section>
  );
}
