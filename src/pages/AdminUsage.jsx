import { useEffect, useMemo, useState } from 'react';
import { getSupabaseClient } from '../api/supabaseClient';
import { NAV_GROUPS, ADMIN_ITEMS, ADMIN_ONLY_ITEMS } from '../config/navigation';
import styles from './AdminUsage.module.css';

// Statistiche d'uso (19/12/2026): visite anonime per pagina, per decidere
// sui numeri quali voci del menu tenere, accorpare o togliere.
const NAV = [
  ...NAV_GROUPS.flatMap(g => g.items.map(i => ({ ...i, group: g.label }))),
  ...[...ADMIN_ITEMS, ...ADMIN_ONLY_ITEMS].map(i => ({ ...i, group: 'Admin' })),
];
const LABEL = Object.fromEntries(NAV.map(i => [i.to, i]));
LABEL['/'] = { label: 'Mission Control', group: '—' };

const fmt = iso => (iso ? new Date(iso).toLocaleDateString('it-IT', { day: '2-digit', month: 'short' }) : '—');

export default function AdminUsage() {
  const [days, setDays] = useState(30);
  const [res, setRes] = useState({ days: null, rows: null, err: null });

  useEffect(() => {
    let alive = true;
    const client = getSupabaseClient();
    const done = (rows, err) => { if (alive) setRes({ days, rows, err }); };
    if (!client) { Promise.resolve().then(() => done(null, 'Supabase non configurato')); return () => { alive = false; }; }
    client.rpc('page_view_stats', { p_days: days }).then(({ data, error }) => {
      if (error) done(null, error.message === 'forbidden' ? 'Accesso riservato allo staff.' : error.message);
      else done(data || [], null);
    });
    return () => { alive = false; };
  }, [days]);
  const rows = res.days === days ? res.rows : null;
  const err = res.days === days ? res.err : null;

  const { visited, unvisited, total } = useMemo(() => {
    const list = rows || [];
    const seen = new Set(list.map(r => r.path));
    return {
      visited: list,
      unvisited: NAV.filter(i => !seen.has(i.to)),
      total: list.reduce((s, r) => s + Number(r.views), 0),
    };
  }, [rows]);
  const max = visited.length ? Number(visited[0].views) : 1;

  return (
    <div className={styles.page}>
      <p className={styles.kicker}>Admin · Sistema</p>
      <h1 className={styles.title}>Statistiche d'uso</h1>
      <p className={styles.note}>
        Visite anonime per pagina: si registra solo l'indirizzo, con codici piloti e gare
        sostituiti da <code>:id</code>. Nessun dato personale.
      </p>

      <div className={styles.tabs}>
        {[7, 30, 90].map(d => (
          <button key={d} type="button" className={d === days ? styles.tabOn : styles.tab} onClick={() => setDays(d)}>
            Ultimi {d} giorni
          </button>
        ))}
        {rows && <span className={styles.total}>{total} visite · {visited.length} pagine</span>}
      </div>

      {err && <p className={styles.error}>{err}</p>}
      {!rows && !err && <p className={styles.note}>Caricamento…</p>}

      {rows && (
        <>
          <table className={styles.table}>
            <thead><tr><th>Pagina</th><th>Sezione</th><th className={styles.num}>Visite</th><th className={styles.num}>Piloti</th><th>Ultima</th></tr></thead>
            <tbody>
              {visited.map(r => {
                const nav = LABEL[r.path];
                return (
                  <tr key={r.path}>
                    <td>
                      <div className={styles.name}>{nav?.label || r.path}</div>
                      <div className={styles.bar}><span style={{ width: `${(Number(r.views) / max) * 100}%` }} /></div>
                    </td>
                    <td className={styles.dim}>{nav?.group || 'Altro'}</td>
                    <td className={styles.num}>{r.views}</td>
                    <td className={styles.num}>{r.member_views}</td>
                    <td className={styles.dim}>{fmt(r.last_view)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <h2 className={styles.subtitle}>Voci di menu mai aperte nel periodo ({unvisited.length})</h2>
          <p className={styles.note}>Candidate da nascondere o accorpare, se restano a zero per alcune settimane.</p>
          <div className={styles.chips}>
            {unvisited.map(i => <span key={i.to} className={styles.chip}>{i.label} <em>{i.group}</em></span>)}
          </div>
        </>
      )}
    </div>
  );
}
