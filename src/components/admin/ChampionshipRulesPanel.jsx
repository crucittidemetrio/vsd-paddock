import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getSupabaseClient } from '../../api/supabaseClient';
import styles from './ChampionshipRulesPanel.module.css';

// Pannello "Regole e penalità" (19/12/2026): scarto, tabella punti,
// penalità a punti (PA) e ritirati/squalificati (RIT/DSQ) gestiti dallo
// staff senza SQL. Salva con la RPC championship_rules_save.

const uid = () => 'adj_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const keyOf = (k, cls) => `${k}||${cls}`;

function DriverSelect({ value, onChange, drivers, classes }) {
  return (
    <select className={styles.input} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">— pilota —</option>
      {value && !drivers.some(d => keyOf(d.driver_key, d.car_class) === value) && (
        <option value={value}>{value.split('||')[0]} · senza risultati ({value.split('||')[1] || 'classe ?'})</option>
      )}
      {classes.map(cls => (
        <optgroup key={cls} label={cls}>
          {drivers.filter(d => d.car_class === cls).map(d => (
            <option key={keyOf(d.driver_key, cls)} value={keyOf(d.driver_key, cls)}>
              {d.name}{d.is_vsd ? ' · team' : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}


export default function ChampionshipRulesPanel({ championshipId, onClose }) {
  const qc = useQueryClient();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [adj, setAdj] = useState([]);
  const [dq, setDq] = useState([]);
  const [dropWorst, setDropWorst] = useState(false);
  const [pointsText, setPointsText] = useState('');
  const [fastest, setFastest] = useState('');
  const [minPct, setMinPct] = useState('');
  const [featured, setFeatured] = useState(false);
  const [content, setContent] = useState('');

  useEffect(() => {
    let alive = true;
    getSupabaseClient()?.rpc('championship_rules_get', { p_id: championshipId }).then(({ data: d, error }) => {
      if (!alive) return;
      if (error) { setErr(error.message === 'forbidden' ? 'Accesso riservato allo staff.' : error.message); return; }
      setData(d);
      setAdj(d.adjustments || []);
      setDq(d.disqualified || []);
      setDropWorst(!!d.drop_worst_round);
      const pr = d.points_rules || {};
      setPointsText((pr.race || []).join(', '));
      setFastest(pr.fastest_lap ?? '');
      setMinPct(pr.min_distance_pct ?? '');
      setFeatured(!!d.featured);
      setContent(d.page_content || '');
    });
    return () => { alive = false; };
  }, [championshipId]);

  if (err) return <div className={styles.panel}><p className={styles.error}>{err}</p><button className={styles.ghost} onClick={onClose}>Chiudi</button></div>;
  if (!data) return <div className={styles.panel}><p className={styles.dim}>Caricamento regole…</p></div>;

  const drivers = data.drivers || [];
  const classes = [...new Set(drivers.map(d => d.car_class))];

  const setRow = (list, setList, i, patch) => setList(list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const pickDriver = (list, setList, i, v) => {
    const [driver_key, car_class] = v.split('||');
    setRow(list, setList, i, { driver_key: driver_key || '', car_class: car_class || '' });
  };

  async function save() {
    setSaving(true); setErr(null); setSaved(false);
    const race = pointsText.split(/[,;\s]+/).map(Number).filter(n => Number.isFinite(n));
    const rules = race.length || fastest !== '' || minPct !== ''
      ? { race, fastest_lap: fastest === '' ? 0 : Number(fastest), min_distance_pct: minPct === '' ? null : Number(minPct) }
      : null;
    const cleanAdj = adj.filter(a => a.driver_key).map(a => ({ ...a, id: a.id || uid(), delta: Number(a.delta) || 0 }));
    const cleanDq = dq.filter(d => d.driver_key);
    const { error } = await getSupabaseClient().rpc('championship_rules_save', {
      p_id: championshipId, p_adjustments: cleanAdj, p_disqualified: cleanDq, p_drop_worst: dropWorst, p_points_rules: rules,
    });
    const pageRes = error ? null : await getSupabaseClient().rpc('championship_page_save', { p_id: championshipId, p_featured: featured, p_content: content });
    setSaving(false);
    if (error || pageRes?.error) { setErr((error || pageRes.error).message); return; }
    setAdj(cleanAdj); setDq(cleanDq); setSaved(true);
    qc.invalidateQueries();
  }

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <h3>Regole e penalità · {data.name}</h3>
        <button className={styles.ghost} onClick={onClose}>Chiudi</button>
      </div>

      <section className={styles.section}>
        <h4>Punteggio</h4>
        <label className={styles.check}>
          <input type="checkbox" checked={dropWorst} onChange={e => setDropWorst(e.target.checked)} />
          Scarta il risultato peggiore di ogni pilota
        </label>
        <div className={styles.grid3}>
          <label>Punti per posizione<input className={styles.input} value={pointsText} onChange={e => setPointsText(e.target.value)} placeholder="25, 18, 15, 12, 10, 8, 6, 4, 2, 1" /></label>
          <label>Bonus giro veloce<input className={styles.input} type="number" value={fastest} onChange={e => setFastest(e.target.value)} placeholder="0" /></label>
          <label>Distanza minima per i punti (%)<input className={styles.input} type="number" value={minPct} onChange={e => setMinPct(e.target.value)} placeholder="50" /></label>
        </div>
        <p className={styles.dim}>La tabella punti viene usata dall'import quando il file della gara non contiene già i punti.</p>
      </section>

      <section className={styles.section}>
        <h4>Penalità a punti <span className={styles.dim}>({adj.length})</span></h4>
        {adj.map((a, i) => (
          <div key={a.id || i} className={styles.rowAdj}>
            <DriverSelect drivers={drivers} classes={classes} value={a.driver_key ? keyOf(a.driver_key, a.car_class) : ''} onChange={v => pickDriver(adj, setAdj, i, v)} />
            <select className={styles.input} value={a.race_id || ''} onChange={e => setRow(adj, setAdj, i, { race_id: e.target.value || null })}>
              <option value="">Tutto il campionato</option>
              {(data.races || []).map(r => <option key={r.race_id} value={r.race_id}>{r.name}</option>)}
            </select>
            <input className={styles.input} type="number" value={a.delta} onChange={e => setRow(adj, setAdj, i, { delta: e.target.value })} title="Punti (negativi = penalità)" />
            <input className={styles.input} value={a.reason || ''} onChange={e => setRow(adj, setAdj, i, { reason: e.target.value })} placeholder="Motivo (es. Art. 7.3)" />
            <button className={styles.del} onClick={() => setAdj(adj.filter((_, j) => j !== i))} aria-label="Rimuovi">✕</button>
          </div>
        ))}
        <button className={styles.add} onClick={() => setAdj([...adj, { id: uid(), driver_key: '', car_class: '', race_id: null, delta: -5, reason: '' }])}>+ Aggiungi penalità</button>
      </section>

      <section className={styles.section}>
        <h4>Ritirati e squalificati <span className={styles.dim}>({dq.length})</span></h4>
        {dq.map((d, i) => (
          <div key={i} className={styles.rowDq}>
            <DriverSelect drivers={drivers} classes={classes} value={d.driver_key ? keyOf(d.driver_key, d.car_class) : ''} onChange={v => pickDriver(dq, setDq, i, v)} />
            <select className={styles.input} value={d.status} onChange={e => setRow(dq, setDq, i, { status: e.target.value })}>
              <option value="RIT">RIT · ritirato</option>
              <option value="DSQ">DSQ · squalificato</option>
            </select>
            <input className={styles.input} value={d.reason || ''} onChange={e => setRow(dq, setDq, i, { reason: e.target.value })} placeholder="Motivo" />
            <button className={styles.del} onClick={() => setDq(dq.filter((_, j) => j !== i))} aria-label="Rimuovi">✕</button>
          </div>
        ))}
        {dq.some(d => d.driver_key && !drivers.some(x => x.driver_key === d.driver_key)) && (
          <p className={styles.dim}>Alcuni piloti non hanno ancora risultati: restano registrati e compaiono appena corrono.</p>
        )}
        <button className={styles.add} onClick={() => setDq([...dq, { driver_key: '', car_class: '', status: 'RIT', reason: 'Ritirato dal campionato' }])}>+ Aggiungi ritirato/squalificato</button>
      </section>

      <section className={styles.section}>
        <h4>Pagina pubblica</h4>
        <label className={styles.check}>
          <input type="checkbox" checked={featured} onChange={e => setFeatured(e.target.checked)} />
          Mostra nel menu "Eventi e campionati"
        </label>
        <textarea className={styles.input} style={{ width: '100%', marginTop: 8 }} rows={8} value={content} onChange={e => setContent(e.target.value)}
          placeholder={'## Regolamento\nTesto…\n\n- Punto elenco\n- **Grassetto** e [link](https://…)'} />
        <p className={styles.dim}>Testo mostrato nella pagina del campionato: ## titoli, - elenchi, **grassetto**, [link](https://…).</p>
      </section>

      <div className={styles.foot}>
        {err && <span className={styles.error}>{err}</span>}
        {saved && <span className={styles.ok}>Salvato. Classifiche aggiornate.</span>}
        <button className={styles.primary} disabled={saving} onClick={save}>{saving ? 'Salvataggio…' : 'Salva regole'}</button>
      </div>
    </div>
  );
}
