import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useImportRaceResults } from '../hooks/useImportRaceResults';
import { getSupabaseClient } from '../api/supabaseClient';
import {
  isAceNative, convertAceNative, isLmuXml, convertLmuXml, suggestClassSuffix,
  hasNoPoints, applyPointsRules,
} from '../utils/resultsConverters';
import styles from './AdminImportResults.module.css';

// ═══════════════════════════════════════════════════════════
// Importazione risultati unica (24/12/2026)
// Un solo riquadro: si trascinano uno o più file (JSON LMU/SimGrid, server
// Assetto Corsa EVO, XML dei server LMU/rFactor 2, iRacing) oppure si
// incolla il testo. Il formato si riconosce da solo; più file della stessa
// gara (server/split diversi, es. ERA GOLD e PLATINUM) vengono uniti in un
// unico import, con un suffisso di classe suggerito dal nome del file.
// La gara di destinazione viene proposta da data e circuito del file.
// ═══════════════════════════════════════════════════════════

const IRACING_IMPORTABLE_SESSIONS = ['QUALIFY', 'HEAT 1', 'FEATURE'];
const FORMAT_LABEL = { lmu: 'LMU / SimGrid', ace: 'Server Assetto Corsa EVO', xml: 'XML server LMU / rFactor 2', iracing: 'iRacing' };

const dateFromName = name => {
  const m = (name || '').match(/(20\d{2})[-_]?(\d{2})[-_]?(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

/** Legge un file/testo e lo porta a { kind:'lmu'|'iracing', data, info, label }. */
function parseOne(text, name) {
  if (isLmuXml(text)) {
    const c = convertLmuXml(text);
    return { kind: 'lmu', source: 'xml', data: c.data, info: c.info };
  }
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { throw new Error('non è un JSON/XML leggibile (' + e.message + ')', { cause: e }); }
  if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].carClass) {
    if (!Array.isArray(parsed[0].result)) throw new Error('manca "result" nel primo gruppo di classe');
    const hasPos = parsed[0].result.some(r => r.position != null);
    return { kind: 'lmu', source: 'lmu', data: parsed, info: { date: dateFromName(name), session: hasPos ? 'race' : 'qualifying' } };
  }
  if (isAceNative(parsed)) {
    const c = convertAceNative(parsed);
    return { kind: 'lmu', source: 'ace', data: c.data, info: { ...c.info, date: dateFromName(name) } };
  }
  if (parsed?.type === 'event_result' && Array.isArray(parsed?.data?.session_results)) {
    const d = parsed.data;
    return {
      kind: 'iracing', source: 'iracing', data: parsed,
      info: { track: [d.track?.track_name, d.track?.config_name].filter(Boolean).join(' '), date: (d.start_time || '').slice(0, 10) || null, session: 'race' },
    };
  }
  throw new Error('formato non riconosciuto');
}

const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ');

export default function AdminImportResults() {
  const navigate = useNavigate();
  const [selectedRaceId, setSelectedRaceId] = useState('');
  const [files, setFiles] = useState([]); // [{ key, name, text, suffix }]
  const [pasted, setPasted] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const racesQuery = useQuery({ queryKey: ['races', { status: 'all' }], queryFn: () => api.races.list(), staleTime: 60_000 });
  const importMutation = useImportRaceResults();

  const selectedRace = useMemo(
    () => (selectedRaceId && racesQuery.data ? racesQuery.data.find(r => r.race_id === selectedRaceId) : null),
    [selectedRaceId, racesQuery.data],
  );
  const champId = selectedRace?.championship_id || null;
  const rulesQuery = useQuery({
    queryKey: ['championshipRules', champId],
    enabled: !!champId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc('championship_rules_get', { p_id: champId });
      if (error) throw error;
      return data;
    },
  });
  const pointsRules = rulesQuery.data?.points_rules || null;

  async function addFiles(list) {
    const added = [];
    for (const f of list) {
      if (!/\.(json|xml|txt)$/i.test(f.name) && !/json|xml/.test(f.type)) continue;
      added.push({ key: `${f.name}-${f.size}-${f.lastModified}`, name: f.name, text: await f.text(), suffix: suggestClassSuffix(f.name) });
    }
    setFiles(prev => [...prev.filter(p => !added.some(a => a.key === p.key)), ...added]);
    setImportResult(null);
  }
  const onDrop = e => { e.preventDefault(); setDragOver(false); addFiles([...e.dataTransfer.files]); };
  const setSuffix = (key, suffix) => setFiles(prev => prev.map(f => (f.key === key ? { ...f, suffix } : f)));
  const removeFile = key => setFiles(prev => prev.filter(f => f.key !== key));

  // ── Analisi di tutti gli input e unione in un unico import ──
  const preview = useMemo(() => {
    const inputs = [...files];
    if (pasted.trim()) inputs.push({ key: 'pasted', name: 'Testo incollato', text: pasted, suffix: '' });
    if (!inputs.length) return null;

    const items = inputs.map(inp => {
      try { return { ...inp, ...parseOne(inp.text, inp.name) }; } catch (e) { return { ...inp, error: e.message }; }
    });
    const bad = items.filter(i => i.error);
    if (bad.length) return { items, error: bad.map(b => `${b.name}: ${b.error}`).join(' · ') };

    const iracing = items.filter(i => i.kind === 'iracing');
    if (iracing.length && items.length > 1) return { items, error: 'Un file iRacing va importato da solo (contiene già tutte le sessioni).' };
    if (iracing.length) {
      const d = iracing[0].data.data;
      const sessions = d.session_results || [];
      const imp = sessions.filter(s => IRACING_IMPORTABLE_SESSIONS.includes((s.simsession_name || '').toUpperCase()));
      if (!imp.length) return { items, error: 'iRacing: nessuna sessione importabile (cerco QUALIFY, HEAT 1, FEATURE). Presenti: ' + sessions.map(s => s.simsession_name).join(', ') };
      return {
        ok: true, items, format: 'iracing', finalJson: iracing[0].text, info: iracing[0].info,
        leagueSeason: d.league_season_name || '', allSessions: sessions.map(s => s.simsession_name || '?'),
        importableSessions: imp.map(s => s.simsession_name), totalDrivers: imp.reduce((n, s) => n + (s.results?.length || 0), 0),
        skippedCount: sessions.length - imp.length,
      };
    }

    const sessionsSeen = new Set(items.map(i => i.info.session));
    if (sessionsSeen.size > 1) return { items, error: 'Hai unito una gara e una qualifica: importale separatamente.' };
    const sessionType = [...sessionsSeen][0];

    let merged = [];
    const seen = new Map();
    for (const it of items) {
      for (const g of it.data) {
        const carClass = [g.carClass || 'Unknown', it.suffix?.trim()].filter(Boolean).join(' ');
        if (seen.has(carClass)) {
          return { items, error: `La classe "${carClass}" compare sia in ${seen.get(carClass)} sia in ${it.name}: aggiungi un suffisso diverso (es. GOLD / PLATINUM) ai file.` };
        }
        seen.set(carClass, it.name);
        merged.push({ ...g, carClass });
      }
    }
    const notes = [];
    if (items.length > 1) notes.push(`${items.length} file uniti in un solo import`);
    if (sessionType === 'race' && hasNoPoints(merged)) {
      if (pointsRules) {
        const r = applyPointsRules(merged, pointsRules);
        if (r.applied) { merged = r.data; notes.push('Punti calcolati dal regolamento del campionato'); }
      } else if (champId) {
        notes.push('Il file non contiene punti e il campionato non ha una tabella punti: impostala in Admin › Campionati › Regole e penalità.');
      } else {
        notes.push('Il file non contiene punti: scegli la gara per applicare il regolamento del campionato.');
      }
    }
    const classes = merged.map(g => ({ name: g.carClass, count: (g.result || []).length }));
    return {
      ok: true, items, format: 'lmu', sessionType, classes, notes,
      totalDrivers: classes.reduce((n, c) => n + c.count, 0),
      finalJson: JSON.stringify(merged),
      info: { track: items.map(i => i.info.track).find(Boolean), date: items.map(i => i.info.date).find(Boolean) },
    };
  }, [files, pasted, pointsRules, champId]);

  // ── Gara suggerita da data e circuito del file ──
  const suggestions = useMemo(() => {
    const races = racesQuery.data || [];
    const info = preview?.info;
    if (!info || (!info.date && !info.track)) return [];
    const trackWords = norm(info.track).split(' ').filter(w => w.length > 3);
    const day = info.date ? new Date(info.date + 'T12:00:00Z').getTime() : null;
    return races.map(r => {
      let score = 0;
      if (day && r.date) {
        const diff = Math.abs(new Date(String(r.date).slice(0, 10) + 'T12:00:00Z').getTime() - day) / 864e5;
        score += diff < 0.5 ? 3 : diff < 1.5 ? 2 : 0;
      }
      const hay = norm(`${r.race_name} ${r.track_id}`);
      if (trackWords.some(w => hay.includes(w))) score += 2;
      return { r, score };
    }).filter(x => x.score >= 3).sort((a, b) => b.score - a.score).slice(0, 3).map(x => x.r);
  }, [preview, racesQuery.data]);

  const canSubmit = selectedRaceId && preview?.ok && !importMutation.isPending;

  function handleImport() {
    if (!canSubmit) return;
    setImportResult(null);
    importMutation.mutate(
      { race_id: selectedRaceId, json_data: preview.finalJson },
      {
        onSuccess: stats => setImportResult({ ok: true, stats }),
        onError: err => setImportResult({ ok: false, error: err.message }),
      },
    );
  }

  function handleReset() {
    setSelectedRaceId('');
    setFiles([]);
    setPasted('');
    setImportResult(null);
  }

  const resultIsIRacing = importResult?.ok && importResult.stats?.by_session;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1>Admin · Importa risultati gara</h1>
        <p>Trascina qui i file dei risultati: il formato si riconosce da solo. Più file della stessa gara (server o split diversi) vengono uniti.</p>
      </header>

      {/* 1. File */}
      <section className={styles.section}>
        <label className={styles.sectionLabel}>1. File risultati</label>
        <label
          className={`${styles.dropZone} ${dragOver ? styles.dropZoneOn : ''}`}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <input type="file" multiple accept=".json,.xml,application/json,text/xml,application/xml"
            className={styles.hiddenInput} onChange={e => { addFiles([...e.target.files]); e.target.value = ''; }} />
          <strong>Trascina qui i file</strong> o clicca per sceglierli
          <span className={styles.dropHint}>LMU / SimGrid (.json) · server Assetto Corsa EVO (.json) · server LMU / rFactor 2 (.xml) · iRacing (.json)</span>
        </label>

        {preview?.items?.length > 0 && (
          <ul className={styles.fileList}>
            {preview.items.map(it => (
              <li key={it.key} className={it.error ? styles.fileBad : styles.fileOk}>
                <span className={styles.fileName}>{it.error ? '❌' : '✓'} {it.name}</span>
                <span className={styles.fileMeta}>
                  {it.error ? it.error : [FORMAT_LABEL[it.source], it.info?.session === 'qualifying' ? 'qualifica' : 'gara', it.info?.track, it.info?.date].filter(Boolean).join(' · ')}
                </span>
                {it.kind === 'lmu' && it.key !== 'pasted' && (
                  <input className={styles.suffix} value={it.suffix} placeholder="suffisso classe (es. GOLD)"
                    onChange={e => setSuffix(it.key, e.target.value)} title="Aggiunto al nome della classe, utile per server/split diversi" />
                )}
                {it.key !== 'pasted' && <button className={styles.fileRemove} onClick={() => removeFile(it.key)} aria-label={`Rimuovi ${it.name}`}>✕</button>}
              </li>
            ))}
          </ul>
        )}

        <details className={styles.pasteBox}>
          <summary>Oppure incolla il testo del file</summary>
          <textarea className={styles.textarea} rows={8} value={pasted} onChange={e => setPasted(e.target.value)}
            placeholder='[{"carClass":"..."}] · {"type":"event_result",...} · <rFactorXML>…' />
        </details>
      </section>

      {/* 2. Gara */}
      <section className={styles.section}>
        <label className={styles.sectionLabel}>2. Gara di destinazione</label>
        {suggestions.length > 0 && !selectedRaceId && (
          <div className={styles.suggestions}>
            <span>Dai file sembra:</span>
            {suggestions.map(r => (
              <button key={r.race_id} className={styles.suggestBtn} onClick={() => setSelectedRaceId(r.race_id)}>
                {r.race_name} · {String(r.date || '').slice(0, 10)}
              </button>
            ))}
          </div>
        )}
        {racesQuery.isLoading && <p className={styles.loadingText}>Caricamento gare…</p>}
        {racesQuery.error && <p className={styles.errorText}>Errore: {racesQuery.error.message}</p>}
        {racesQuery.data && (
          <select className={styles.select} value={selectedRaceId} onChange={e => setSelectedRaceId(e.target.value)}>
            <option value="">— Seleziona una gara —</option>
            {racesQuery.data.map(r => (
              <option key={r.race_id} value={r.race_id}>
                {r.race_id} — {r.race_name} ({r.status}){r.championship_name ? ` · 🏆 ${r.championship_name}` : ''}
              </option>
            ))}
          </select>
        )}
        {selectedRace && (
          <div className={styles.raceMeta}>sim: {selectedRace.sim} · track: {selectedRace.track_id} · data: {String(selectedRace.date || '').slice(0, 10)}</div>
        )}
      </section>

      {/* Anteprima */}
      {preview && (
        <section className={styles.section}>
          <label className={styles.sectionLabel}>Anteprima</label>
          {preview.error ? (
            <p className={styles.previewError}>❌ {preview.error}</p>
          ) : preview.format === 'lmu' ? (
            <div className={styles.previewBody}>
              <p className={styles.previewOk}>✓ Pronto da importare · {preview.sessionType === 'race' ? 'gara' : 'qualifica'}</p>
              {(preview.notes || []).map((n, i) => <p key={i} className={styles.detected}>• {n}</p>)}
              <ul className={styles.previewClasses}>
                {preview.classes.map(c => <li key={c.name}>• <strong>{c.name}</strong>: {c.count} piloti</li>)}
              </ul>
              <p className={styles.previewTotal}>Totale: {preview.totalDrivers} risultati</p>
            </div>
          ) : (
            <div className={styles.previewBody}>
              <p className={styles.previewOk}>✓ iRacing · {preview.info.track}</p>
              {preview.leagueSeason && <p>Lega/Stagione: <em>{preview.leagueSeason}</em></p>}
              <p>Sessioni importate: <span className={styles.detected}>{preview.importableSessions.join(', ')}</span></p>
              {preview.skippedCount > 0 && <p className={styles.previewSkipped}>Saltate: {preview.skippedCount} sessioni (prove/warmup)</p>}
              <p className={styles.previewTotal}>Totale: {preview.totalDrivers} righe</p>
            </div>
          )}
        </section>
      )}

      <div className={styles.actions}>
        <button onClick={handleImport} disabled={!canSubmit} className={styles.btnPrimary}>
          {importMutation.isPending ? 'Importazione…' : 'Importa risultati'}
        </button>
        <button onClick={handleReset} className={styles.btnSecondary}>Ricomincia</button>
      </div>

      {importResult && (importResult.ok ? (
        <section className={styles.resultSuccess}>
          <h3 className={styles.resultTitleOk}>✓ Importazione completata</h3>
          <div className={styles.statsGrid}>
            <div>Importati: <strong>{importResult.stats.imported}</strong></div>
            {resultIsIRacing ? (
              <>
                <div>Qualifica: <strong>{importResult.stats.by_session.qualifying || 0}</strong></div>
                <div>Heat: <strong>{importResult.stats.by_session.heat || 0}</strong></div>
                <div>Gara: <strong>{importResult.stats.by_session.race || 0}</strong></div>
              </>
            ) : (
              <div>Sessione: <strong>{importResult.stats.session_type}</strong></div>
            )}
            <div>Piloti VSD: <strong>{importResult.stats.vsd_matched}</strong></div>
            <div>Esterni: <strong>{importResult.stats.external}</strong></div>
            <div>DNF: <strong>{importResult.stats.dnf}</strong></div>
            <div>DNS: <strong>{importResult.stats.dns}</strong></div>
          </div>
          <button onClick={() => navigate(`/race/${selectedRaceId}`)} className={styles.openRaceLink}>→ Apri dettaglio gara</button>
        </section>
      ) : (
        <section className={styles.resultError}>
          <h3 className={styles.resultTitleError}>❌ Errore</h3>
          <p>{importResult.error}</p>
        </section>
      ))}
    </div>
  );
}
