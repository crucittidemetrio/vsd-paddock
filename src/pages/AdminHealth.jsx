import { useQuery } from '@tanstack/react-query';
import { getSupabaseClient } from '../api/supabaseClient';
import styles from './AdminUsage.module.css';

// Salute del sistema (19/12/2026): attività programmate, chiamate andate
// male nelle ultime 24 ore, sync Garage61 e dati di base, in una pagina.

const fmt = iso => (iso ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const LABELS = {
  'notif-birthday-daily': 'Compleanni', 'notif-weekly-digest': 'Riepilogo settimanale', 'notif-sponsor-follow-up': 'Promemoria sponsor',
  'notif-rsvp-reminder': 'Promemoria presenze', 'notif-skill-index-snapshot': 'Istantanea rating', 'notif-stint-notifications': 'Notifiche stint',
  'notif-upcoming-race-push': 'Avviso gara imminente', 'notif-team-session-reminder': 'Promemoria sessioni team', 'notif-roster-activity': 'Attività roster',
  'notif-results-missing': 'Risultati mancanti', 'garage61-sync': 'Sync Garage61', 'notif-race-briefing': 'Briefing pre-gara', 'notif-weekly-plan': 'Piano della settimana (DM)', 'discord-automations': 'Automazioni Discord',
};

function Dot({ ok, warn }) {
  const c = ok ? '#22c55e' : warn ? '#f6c453' : 'var(--vsd-red)';
  return <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: c, boxShadow: `0 0 6px ${c}`, marginRight: 8 }} />;
}

export default function AdminHealth() {
  const q = useQuery({
    queryKey: ['systemHealth'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc('system_health');
      if (error) throw error;
      return data;
    },
  });
  const h = q.data;
  const g = h?.garage61 || {};
  const errs = h?.http_errors_24h || [];
  const cron = h?.cron || [];
  const badCron = cron.filter(c => c.active && (c.last_status && c.last_status !== 'succeeded'));
  const gPaused = g.retry_until && new Date(g.retry_until) > new Date();

  return (
    <div className={styles.page}>
      <p className={styles.kicker}>Admin · Sistema</p>
      <h1 className={styles.title}>Salute del sistema</h1>
      <p className={styles.note}>Si aggiorna da sola ogni minuto. Verde = tutto ok, giallo = da tenere d'occhio, rosso = da sistemare.</p>
      {q.error && <p className={styles.error}>{q.error.message === 'forbidden' ? 'Accesso riservato allo staff.' : q.error.message}</p>}
      {!h && !q.error && <p className={styles.note}>Caricamento…</p>}
      {h && (
        <>
          <div className={styles.chips} style={{ margin: '16px 0' }}>
            <span className={styles.chip}><Dot ok={!badCron.length} />Attività programmate: {cron.filter(c => c.active).length - badCron.length}/{cron.filter(c => c.active).length} ok</span>
            <span className={styles.chip}><Dot ok={errs.length === 0} warn={errs.length > 0 && errs.length < 10} />Chiamate con problemi (24h): {errs.length} su {h.http_total_24h}</span>
            <span className={styles.chip}><Dot ok={!g.error} warn={gPaused || !!g.error} />Garage61: {gPaused ? 'in pausa' : g.error ? 'avviso' : 'ok'}</span>
            <span className={styles.chip}><Dot ok={!h.data.pending_laps} warn={h.data.pending_laps > 0} />Best lap da verificare: {h.data.pending_laps}</span>
          </div>

          <h2 className={styles.subtitle}>Attività programmate</h2>
          <table className={styles.table}>
            <thead><tr><th>Attività</th><th>Frequenza</th><th>Ultima esecuzione</th><th className={styles.num}>Esecuzioni 24h</th><th className={styles.num}>Fallite 24h</th></tr></thead>
            <tbody>
              {cron.map(c => (
                <tr key={c.id}>
                  <td><Dot ok={c.last_status === 'succeeded' && !c.fails_24h} warn={c.fails_24h > 0 && c.last_status === 'succeeded'} />{LABELS[c.name] || c.name}{!c.active && <em className={styles.dim}> (disattivata)</em>}</td>
                  <td className={styles.dim}><code>{c.schedule}</code></td>
                  <td className={styles.dim}>{fmt(c.last_run)}</td>
                  <td className={styles.num}>{c.runs_24h}</td>
                  <td className={styles.num}>{c.fails_24h}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className={styles.subtitle}>Garage61</h2>
          <p className={styles.note}>
            Ultimo giro completo {fmt(g.last_full_cycle)} · piste {g.pos ?? '—'}/{g.total ?? '—'} · ultimo giro importato {fmt(g.last_import_at)}
            {gPaused && <> · <strong>in pausa fino alle {fmt(g.retry_until)}</strong></>}
            {g.error && <><br />Ultimo avviso: {g.error}</>}
          </p>

          <h2 className={styles.subtitle}>Chiamate con problemi nelle ultime 24 ore ({errs.length})</h2>
          {errs.length === 0 ? <p className={styles.note}>Nessuna.</p> : (
            <table className={styles.table}>
              <thead><tr><th>Quando</th><th>Esito</th><th>Dettaglio</th></tr></thead>
              <tbody>
                {errs.map((e, i) => (
                  <tr key={i}>
                    <td className={styles.dim}>{fmt(e.at)}</td>
                    <td>{e.timed_out ? 'tempo scaduto' : e.status || 'errore'}</td>
                    <td className={styles.dim} style={{ wordBreak: 'break-word' }}>{e.error || e.body}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2 className={styles.subtitle}>Dati</h2>
          <p className={styles.note}>
            Ultimo import risultati {fmt(h.data.last_race_import)} · visite ultime 24h {h.data.page_views_24h} · database {h.data.db_size_mb} MB
          </p>
        </>
      )}
    </div>
  );
}
