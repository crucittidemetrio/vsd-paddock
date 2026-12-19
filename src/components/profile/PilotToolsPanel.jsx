import { useEffect, useState } from 'react';
import { getSupabaseClient } from '../../api/supabaseClient';
import './PilotToolsPanel.css';

// Strumenti personali del pilota (19/12/2026), visibili solo sul proprio
// profilo: calendario sincronizzabile, obiettivi stagionali, esportazione dati.

const KINDS = {
  podiums: { label: 'Podi in stagione', unit: '', better: 'more' },
  wins: { label: 'Vittorie in stagione', unit: '', better: 'more' },
  races: { label: 'Gare disputate', unit: '', better: 'more' },
  best_finish: { label: 'Miglior piazzamento in gara (P)', unit: 'P', better: 'less' },
  elo: { label: 'Elo almeno', unit: '', better: 'more' },
  safety: { label: 'Safety almeno', unit: '', better: 'more' },
  custom: { label: 'Obiettivo libero', unit: '', better: null },
};

const rpc = (fn, args) => getSupabaseClient().rpc(fn, args);

function CalendarCard() {
  const [token, setToken] = useState(null);
  const [msg, setMsg] = useState('');
  const link = token ? `${window.location.origin}/api/calendar?t=${token}` : '';
  async function load(reset = false) {
    const { data, error } = await rpc('calendar_token_get', { p_reset: reset });
    if (error) setMsg(error.message); else { setToken(data); setMsg(reset ? 'Nuovo link creato: quello vecchio non funziona più.' : ''); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setMsg('Link copiato.'); } catch { setMsg('Copia il link a mano.'); }
  }
  return (
    <div className="ptp-card">
      <h3>📅 Calendario sul telefono</h3>
      <p className="ptp-dim">Le gare del team nel tuo Google Calendar, Apple Calendario o Outlook, aggiornate da sole. Quelle a cui hai detto di no non compaiono.</p>
      {!token ? (
        <button type="button" className="ptp-btn" onClick={() => load(false)}>Crea il mio link</button>
      ) : (
        <>
          <input className="ptp-input" readOnly value={link} onFocus={e => e.target.select()} />
          <div className="ptp-row">
            <button type="button" className="ptp-btn" onClick={copy}>Copia link</button>
            <a className="ptp-btn ptp-ghost" href={link.replace(/^https?:/, 'webcal:')}>Apri nel calendario</a>
            <button type="button" className="ptp-link" onClick={() => load(true)}>Rigenera</button>
          </div>
          <p className="ptp-dim">Google Calendar: Altri calendari › + › Da URL, incolla il link. Il link è personale: non condividerlo.</p>
        </>
      )}
      {msg && <p className="ptp-msg">{msg}</p>}
    </div>
  );
}

function progressOf(g, p) {
  if (g.kind === 'custom') return { pct: g.done ? 100 : 0, text: g.done ? 'Fatto' : 'Da fare' };
  const cur = p?.[g.kind];
  const t = Number(g.target);
  if (cur == null || !t) return { pct: 0, text: cur == null ? 'Nessun dato ancora' : `Attuale ${cur}` };
  const pct = KINDS[g.kind].better === 'less' ? Math.min(100, Math.round((t / cur) * 100)) : Math.min(100, Math.round((cur / t) * 100));
  const reached = KINDS[g.kind].better === 'less' ? cur <= t : cur >= t;
  return { pct: reached ? 100 : pct, text: `${KINDS[g.kind].unit}${cur} su ${KINDS[g.kind].unit}${t}${reached ? ' · raggiunto!' : ''}` };
}

function GoalsCard() {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    rpc('goals_get', {}).then(({ data: d, error }) => { if (alive) { if (error) setErr(error.message); else setData(d); } });
    return () => { alive = false; };
  }, []);
  async function save() {
    const { data: d, error } = await rpc('goals_save', { p_goals: draft });
    if (error) { setErr(error.message); return; }
    setData(d); setEdit(false); setErr('');
  }
  async function toggleDone(i) {
    const goals = data.goals.map((g, j) => (j === i ? { ...g, done: !g.done } : g));
    const { data: d } = await rpc('goals_save', { p_goals: goals });
    if (d) setData(d);
  }
  if (!data) return <div className="ptp-card"><h3>🎯 Obiettivi {new Date().getFullYear()}</h3><p className="ptp-dim">{err || 'Caricamento…'}</p></div>;
  return (
    <div className="ptp-card">
      <h3>🎯 Obiettivi {data.season}</h3>
      {!edit ? (
        <>
          {data.goals.length === 0 && <p className="ptp-dim">Fissa fino a 5 obiettivi per la stagione: il Paddock misura da solo i progressi.</p>}
          {data.goals.map((g, i) => {
            const pr = progressOf(g, data.progress);
            return (
              <div key={g.id} className="ptp-goal">
                <div className="ptp-goal-head">
                  <span>{g.kind === 'custom' ? g.label : `${KINDS[g.kind].label} ${KINDS[g.kind].unit}${g.target ?? ''}`}</span>
                  {g.kind === 'custom'
                    ? <button type="button" className="ptp-link" onClick={() => toggleDone(i)}>{g.done ? '✓ fatto' : 'segna fatto'}</button>
                    : <em>{pr.text}</em>}
                </div>
                <div className="ptp-bar"><span style={{ width: `${pr.pct}%` }} /></div>
              </div>
            );
          })}
          <button type="button" className="ptp-btn ptp-ghost" onClick={() => { setDraft(data.goals.map(({ kind, target, label, done }) => ({ kind, target, label, done }))); setEdit(true); }}>
            {data.goals.length ? 'Modifica obiettivi' : 'Imposta obiettivi'}
          </button>
        </>
      ) : (
        <>
          {draft.map((g, i) => (
            <div key={i} className="ptp-row">
              <select className="ptp-input" value={g.kind} onChange={e => setDraft(draft.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x)))}>
                {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              {g.kind === 'custom'
                ? <input className="ptp-input" placeholder="Es. correre la 24h di Le Mans" value={g.label || ''} onChange={e => setDraft(draft.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                : <input className="ptp-input ptp-num" type="number" placeholder="Valore" value={g.target ?? ''} onChange={e => setDraft(draft.map((x, j) => (j === i ? { ...x, target: e.target.value } : x)))} />}
              <button type="button" className="ptp-link" onClick={() => setDraft(draft.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          {draft.length < 5 && <button type="button" className="ptp-link" onClick={() => setDraft([...draft, { kind: 'podiums', target: 1 }])}>+ Aggiungi obiettivo</button>}
          <div className="ptp-row">
            <button type="button" className="ptp-btn" onClick={save}>Salva</button>
            <button type="button" className="ptp-btn ptp-ghost" onClick={() => setEdit(false)}>Annulla</button>
          </div>
        </>
      )}
      {err && <p className="ptp-msg">{err}</p>}
    </div>
  );
}

function ExportCard() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function download() {
    setBusy(true); setMsg('');
    const { data, error } = await rpc('my_data_export', {});
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `i-miei-dati-vsd-paddock-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg('Download avviato.');
  }
  return (
    <div className="ptp-card">
      <h3>🗂️ I miei dati</h3>
      <p className="ptp-dim">Scarica in un file tutti i dati che il Paddock conserva su di te: profilo, consensi, risultati, best lap, presenze, rating e obiettivi.</p>
      <button type="button" className="ptp-btn ptp-ghost" disabled={busy} onClick={download}>{busy ? 'Preparazione…' : 'Scarica i miei dati'}</button>
      {msg && <p className="ptp-msg">{msg}</p>}
    </div>
  );
}

export default function PilotToolsPanel() {
  return (
    <section className="ptp">
      <GoalsCard />
      <CalendarCard />
      <ExportCard />
    </section>
  );
}
