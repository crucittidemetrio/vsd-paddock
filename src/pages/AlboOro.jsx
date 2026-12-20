import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getSupabaseClient } from '../api/supabaseClient';
import { useAuth } from '../hooks/useAuth';
import { useDrivers } from '../hooks/useRoster';
import styles from './AlboOro.module.css';

// Albo d'oro VSD (20/12/2026): podi finali di campionato dei piloti VSD.
// Le voci arrivano da sole quando un campionato viene chiuso (trigger su
// championships.status = completed); lo staff aggiunge a mano le stagioni
// storiche e può nascondere una voce. Anche gli ex piloti restano: la
// storia del team è di chi l'ha scritta con i nostri colori.

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };
const PLACE = { 1: 'Campione', 2: '2° posto', 3: '3° posto' };

function Avatar({ h, size = 64 }) {
  const initials = (h.driver_name || '?').slice(0, 1);
  return h.avatar_url
    ? <img className={styles.avatar} style={{ width: size, height: size }} src={h.avatar_url} alt="" loading="lazy" />
    : <span className={styles.avatar} style={{ width: size, height: size }}>{initials}</span>;
}

function DriverName({ h }) {
  const inner = <>{h.driver_name}{h.is_ex && <em className={styles.ex}>ex VSD</em>}</>;
  return h.driver_id && !h.is_ex ? <Link to={`/roster/${h.driver_id}`} className={styles.driverLink}>{inner}</Link> : <span>{inner}</span>;
}

function AddForm({ onDone }) {
  const qc = useQueryClient();
  const drivers = useDrivers({});
  const list = useMemo(() => {
    const d = drivers.data?.drivers || drivers.data || [];
    return (Array.isArray(d) ? d : []).slice().sort((a, b) => (a.display_name || '').localeCompare(b.display_name || ''));
  }, [drivers.data]);
  const [f, setF] = useState({ season: String(new Date().getFullYear()), championship: '', car_class: '', position: '1', driver_id: '', driver_label: '', note: '', sort_date: '' });
  const set = k => e => setF(s => ({ ...s, [k]: e.target.value }));
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await getSupabaseClient().rpc('honours_save', { p: f });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['honours'] }); onDone(); },
  });
  return (
    <form className={styles.form} onSubmit={e => { e.preventDefault(); save.mutate(); }}>
      <label>Stagione<input value={f.season} onChange={set('season')} required /></label>
      <label>Campionato<input value={f.championship} onChange={set('championship')} placeholder="es. ERA Season 2" required /></label>
      <label>Classe / server<input value={f.car_class} onChange={set('car_class')} placeholder="es. LMGT3 GOLD" /></label>
      <label>Posizione
        <select value={f.position} onChange={set('position')}>
          <option value="1">🥇 1° (titolo)</option><option value="2">🥈 2°</option><option value="3">🥉 3°</option>
        </select>
      </label>
      <label>Pilota
        <select value={f.driver_id} onChange={set('driver_id')}>
          <option value="">— scrivi il nome qui sotto —</option>
          {list.map(d => <option key={d.id} value={d.id}>{d.display_name}{d.status && d.status !== 'active' ? ' (ex)' : ''}</option>)}
        </select>
      </label>
      {!f.driver_id && <label>Nome pilota<input value={f.driver_label} onChange={set('driver_label')} placeholder="es. Mario R." /></label>}
      <label>Data fine campionato<input type="date" value={f.sort_date} onChange={set('sort_date')} /></label>
      <label className={styles.wide}>Nota<input value={f.note} onChange={set('note')} placeholder="facoltativa" /></label>
      <div className={styles.formActions}>
        <button type="submit" className={styles.btn} disabled={save.isPending}>{save.isPending ? 'Salvo…' : 'Aggiungi all\'albo'}</button>
        <button type="button" className={styles.btnGhost} onClick={onDone}>Annulla</button>
        {save.error && <span className={styles.error}>{save.error.message}</span>}
      </div>
    </form>
  );
}

export default function AlboOro() {
  const { isStaff } = useAuth();
  const qc = useQueryClient();
  const [manage, setManage] = useState(false);
  const [adding, setAdding] = useState(false);
  const q = useQuery({
    queryKey: ['honours', manage],
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc('honours_list', { p_all: manage });
      if (error) throw error;
      return data || [];
    },
  });
  const remove = useMutation({
    mutationFn: async h => {
      const { error } = await getSupabaseClient().rpc(h.hidden ? 'honours_save' : 'honours_delete', h.hidden ? { p: { id: h.id, hidden: false } } : { p_id: h.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['honours'] }),
  });

  const items = useMemo(() => q.data || [], [q.data]);
  const titles = items.filter(h => h.position === 1 && !h.hidden);
  const seasons = useMemo(() => {
    const map = new Map();
    for (const h of items) {
      if (!map.has(h.season)) map.set(h.season, new Map());
      const champs = map.get(h.season);
      if (!champs.has(h.championship)) champs.set(h.championship, []);
      champs.get(h.championship).push(h);
    }
    return [...map.entries()].sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  }, [items]);
  const count = n => items.filter(h => h.position === n && !h.hidden).length;

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.kicker}>Virtual Sim Driver</p>
        <h1 className={styles.title}>Albo d'oro</h1>
        <p className={styles.lead}>Titoli e podi conquistati con i colori VSD. Chi è passato da qui ha lasciato il segno: la storia del team è anche sua.</p>
        <div className={styles.counters}>
          <span><b>{count(1)}</b> titoli</span>
          <span><b>{count(1) + count(2) + count(3)}</b> podi finali</span>
          <span><b>{new Set(items.filter(h => !h.hidden).map(h => h.driver_id || h.driver_name)).size}</b> piloti a podio</span>
        </div>
        {isStaff && (
          <div className={styles.staffBar}>
            <button className={manage ? styles.btn : styles.btnGhost} onClick={() => setManage(m => !m)}>{manage ? 'Fine gestione' : 'Gestisci'}</button>
            {manage && <button className={styles.btnGhost} onClick={() => setAdding(a => !a)}>+ Aggiungi risultato storico</button>}
          </div>
        )}
      </header>

      {adding && manage && <AddForm onDone={() => setAdding(false)} />}
      {q.error && <p className={styles.error}>{q.error.message}</p>}
      {q.isLoading && <p className={styles.note}>Caricamento…</p>}

      {titles.length > 0 && (
        <section>
          <h2 className={styles.section}>🏆 I nostri campioni</h2>
          <div className={styles.champGrid}>
            {titles.map(h => (
              <article key={h.id} className={styles.champCard}>
                <Avatar h={h} size={96} />
                <div className={styles.champName}><DriverName h={h} /></div>
                <div className={styles.champWhat}>{h.championship}</div>
                <div className={styles.champMeta}>{[h.car_class, h.season].filter(Boolean).join(' · ')}</div>
              </article>
            ))}
          </div>
        </section>
      )}

      {seasons.map(([season, champs]) => (
        <section key={season}>
          <h2 className={styles.section}>Stagione {season}</h2>
          <div className={styles.champList}>
            {[...champs.entries()].map(([name, rows]) => (
              <div key={name} className={styles.board}>
                <h3 className={styles.boardTitle}>
                  {rows[0].championship_id ? <Link to={`/championships/${rows[0].championship_id}`}>{name}</Link> : name}
                </h3>
                <ul className={styles.rows}>
                  {rows.slice().sort((a, b) => (a.car_class || '').localeCompare(b.car_class || '') || a.position - b.position).map(h => (
                    <li key={h.id} className={`${styles.row} ${h.position === 1 ? styles.gold : ''} ${h.hidden ? styles.hidden : ''}`}>
                      <span className={styles.medal} title={PLACE[h.position]}>{MEDAL[h.position]}</span>
                      <Avatar h={h} size={34} />
                      <span className={styles.rowName}><DriverName h={h} /></span>
                      <span className={styles.rowClass}>{h.car_class}</span>
                      {h.note && <span className={styles.rowNote}>{h.note}</span>}
                      {manage && (
                        <button className={styles.rowBtn} onClick={() => remove.mutate(h)} disabled={remove.isPending}>
                          {h.hidden ? 'Mostra' : h.source === 'auto' ? 'Nascondi' : 'Elimina'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
      {!q.isLoading && !items.length && <p className={styles.note}>Ancora nessun risultato in bacheca.</p>}
    </div>
  );
}
