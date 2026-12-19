import { publicName } from '../utils/driverName';
import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import StintTimeline from '../components/race/StintTimeline';
import CrewRoster from '../components/race/CrewRoster';
import RaceRSVP from '../components/race/RaceRSVP';
import AddToCalendarButton from '../components/race/AddToCalendarButton';
import { useStints } from '../hooks/useEnduranceStints';
import { useRaceCrews } from '../hooks/useRaceCrews';
import { useAuth } from '../hooks/useAuth';
import { useParams, Link } from 'react-router-dom';
import { useRace, useReports } from '../hooks/useRaces';
import { useRaceResults } from '../hooks/useRaceResults';
import { useTracks, useCars } from '../hooks/useLookups';
import { useDrivers } from '../hooks/useRoster';
import { formatTrackInfo, formatCarInfo } from '../utils/format';
import { trackAccentColor } from '../utils/trackAccent';
import { usePageMeta } from '../hooks/usePageMeta';
import { normalizeImageUrl } from '../utils/driveUrl';
import { useBlobUpload } from '../hooks/useBlobUpload';
import RaceResultsSection from '../components/race/RaceResultsSection';
import RaceDebrief from '../components/race/RaceDebrief';
import RaceRecap from '../components/wow/RaceRecap';
import IncidentReportSection from '../components/shared/IncidentReportSection';
import TrackKerbBackdrop from '../components/shared/TrackKerbBackdrop';
import './Page.css';
import './RaceDetail.css';
import MyRaceReport from '../components/race/MyRaceReport';
import RequireTier from '../components/auth/RequireTier';
import LoginPrompt from '../components/auth/LoginPrompt';

const STATUS_LABELS = {
  draft:       'BOZZA',
  scheduled:   'PROGRAMMATA',
  in_progress: 'IN CORSO',
  live:        'LIVE',
  completed:   'CONCLUSA',
  cancelled:   'ANNULLATA',
};

// Transizioni disponibili per ogni stato
const STATUS_TRANSITIONS = {
  draft:       [
    { to: 'scheduled',   label: 'Pubblica',   icon: '📋' },
    { to: 'cancelled',   label: 'Annulla',    icon: '✕', danger: true },
  ],
  scheduled:   [
    { to: 'in_progress', label: 'Avvia',      icon: '▶' },
    { to: 'completed',   label: 'Concludi',   icon: '✓' },
    { to: 'cancelled',   label: 'Annulla',    icon: '✕', danger: true },
  ],
  in_progress: [
    { to: 'completed',   label: 'Concludi',   icon: '✓' },
    { to: 'cancelled',   label: 'Annulla',    icon: '✕', danger: true },
  ],
  completed:   [
    { to: 'in_progress', label: 'Riapri',     icon: '↩' },
  ],
  cancelled:   [
    { to: 'scheduled',   label: 'Ripristina', icon: '↩' },
  ],
};

function StatusControl({ race, onUpdated }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const transitions = STATUS_TRANSITIONS[race.status] || [];
  if (transitions.length === 0) return null;

  async function handleTransition(newStatus) {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await api.races.update({ race_id: race.race_id, status: newStatus });
      setSuccess(`Stato → ${STATUS_LABELS[newStatus] || newStatus}`);
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Errore aggiornamento stato');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rd-status-control">
      <div className="rd-status-control-label">⚙ Cambia stato</div>
      <div className="rd-status-control-actions">
        {transitions.map(t => (
          <button
            key={t.to}
            className={`rd-status-btn${t.danger ? ' rd-status-btn--danger' : ''}`}
            disabled={loading}
            onClick={() => handleTransition(t.to)}
          >
            <span aria-hidden="true">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>
      {error   && <div className="rd-status-msg rd-status-msg--error">{error}</div>}
      {success && <div className="rd-status-msg rd-status-msg--ok">{success}</div>}
    </div>
  );
}

function formatRaceDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString('it-IT', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || minutes === '') return '—';
  const m = Number(minutes);
  if (isNaN(m)) return '—';
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h === 0) return `${mm} min`;
  if (mm === 0) return `${h}h`;
  return `${h}h ${mm}min`;
}

function formatLapMs(ms) {
  if (ms === null || ms === undefined || ms === '') return null;
  const total = Number(ms);
  if (isNaN(total) || total <= 0) return null;
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function getDriverName(driverId, drivers) {
  if (!driverId) return '—';
  if (!Array.isArray(drivers)) return driverId;
  const d = drivers.find(x => x.driver_id === driverId);
  if (!d) return driverId;
  return publicName(d) || d.full_name || driverId;
}

function ReportCard({ report, drivers }) {
  const driverName = getDriverName(report.driver_id, drivers);
  const lapDisplay = formatLapMs(report.best_lap_ms);
  const hasStaffRating = report.staff_rating != null && String(report.staff_rating).trim() !== '';
  const hasStaffNotes = report.staff_notes && String(report.staff_notes).trim() !== '';
  const hasStaff = hasStaffRating || hasStaffNotes;

  return (
    <div className="rd-report-card">
      <div className="rd-report-header">
        <div className="rd-report-pos-driver">
          <span className="rd-report-pos">P{report.finish_position}</span>
          <span className="rd-report-driver">{driverName}</span>
        </div>
        {lapDisplay && (
          <div className="rd-report-best-lap" title="Best lap in race">{lapDisplay}</div>
        )}
      </div>

      <div className="rd-report-meta">
        {report.grid_position != null && (
          <span>Partito {report.grid_position}°</span>
        )}
        {report.incidents != null && report.incidents > 0 && (
          <span>· {report.incidents} {report.incidents === 1 ? 'incidente' : 'incidenti'}</span>
        )}
      </div>

      {(report.incident_notes || report.damage_report || report.strategy_notes) && (
        <div className="rd-report-body">
          {report.incident_notes && (
            <div className="rd-report-block">
              <div className="rd-info-label">Incidenti</div>
              <div className="rd-report-text">{report.incident_notes}</div>
            </div>
          )}
          {report.damage_report && (
            <div className="rd-report-block">
              <div className="rd-info-label">Danni</div>
              <div className="rd-report-text">{report.damage_report}</div>
            </div>
          )}
          {report.strategy_notes && (
            <div className="rd-report-block">
              <div className="rd-info-label">Strategia</div>
              <div className="rd-report-text">{report.strategy_notes}</div>
            </div>
          )}
        </div>
      )}

      {hasStaff && (
        <div className="rd-staff-feedback">
          <div className="rd-staff-header">
            <span className="rd-staff-label">Staff Feedback</span>
            {hasStaffRating && (
              <span className="rd-staff-rating">Rating {report.staff_rating}/10</span>
            )}
          </div>
          {report.staff_notes && (
            <div className="rd-report-text">{report.staff_notes}</div>
          )}
        </div>
      )}
    </div>
  );
}

function GallerySection({ race, isStaff, onUpdated }) {
  // FIX #363 (20/09/2026, trovato durante validazione live #337 su RACE014):
  // gallery_urls in Postgres è un text[] reale (colonna array, vedi schema
  // races), e il client Supabase lo consegna già come array JS — non più
  // come stringa CSV del vecchio Apps Script. (race.gallery_urls || '')
  // valutava [] come truthy e chiamava .split su un array, mandando in crash
  // l'intera pagina /race/:raceId per qualunque gara (anche con galleria
  // vuota). Gestiamo entrambe le forme per compatibilità.
  const rawGallery = race.gallery_urls;
  const urls = (Array.isArray(rawGallery) ? rawGallery : String(rawGallery || '').split(','))
    .map(u => (u || '').trim())
    .filter(Boolean);

  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(urls.join('\n'));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [lightbox, setLightbox] = useState(null);

  // #380 (21/09/2026): prima solo incolla-URL (Drive/Discord/Imgur) —
  // Demetrio ha chiesto un vero upload. Stesso pattern Vercel Blob già
  // in produzione per il Media Gallery del Social Manager. La textarea
  // resta: dopo l'upload l'URL risultante viene semplicemente aggiunto
  // lì, così restano modificabili/rimovibili prima di Salva.
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);
  const { uploadFiles, uploading, progress, error: uploadError } = useBlobUpload();

  async function handleUpload(fileList) {
    try {
      const results = await uploadFiles(fileList);
      if (results.length === 0) return;
      setText(t => [t, ...results.map(r => r.url)].filter(Boolean).join('\n'));
    } catch {
      // errore già in uploadError, mostrato sotto
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const newUrls = text.split('\n').map(u => normalizeImageUrl(u)).filter(Boolean);
      await api.races.updateGallery({ race_id: race.race_id, gallery_urls: newUrls });
      setEditing(false);
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Errore salvataggio galleria');
    } finally {
      setSaving(false);
    }
  }

  if (!isStaff && urls.length === 0) return null;

  return (
    <section className="rd-section">
      <div className="rd-gallery-header">
        <h2 className="rd-section-title">📷 Galleria</h2>
        {isStaff && !editing && (
          <button className="rd-gallery-edit-btn" onClick={() => { setText(urls.join('\n')); setEditing(true); }}>
            {urls.length > 0 ? 'Modifica' : '+ Aggiungi foto'}
          </button>
        )}
      </div>

      {editing ? (
        <div className="rd-gallery-editor">
          <div
            className={`rd-gallery-dropzone${dragOver ? ' rd-gallery-dropzone-active' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => handleUpload(e.target.files)}
            />
            {uploading
              ? <span className="rd-gallery-dropzone-progress">{progress || 'Caricamento…'}</span>
              : <span>📤 Trascina qui le foto o clicca per scegliere un file</span>}
          </div>
          <textarea
            className="rd-gallery-textarea"
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Un URL per riga (Google Drive, Discord, Imgur...)"
            rows={6}
          />
          <div className="rd-gallery-editor-actions">
            <button className="rd-gallery-save-btn" disabled={saving} onClick={handleSave}>
              {saving ? 'Salvataggio…' : 'Salva'}
            </button>
            <button className="rd-gallery-cancel-btn" disabled={saving} onClick={() => setEditing(false)}>
              Annulla
            </button>
          </div>
          {(error || uploadError) && <div className="rd-gallery-error">{error || uploadError}</div>}
        </div>
      ) : urls.length > 0 ? (
        <div className="rd-gallery-grid">
          {urls.map((url, i) => (
            <button
              key={url + i}
              className="rd-gallery-thumb"
              onClick={() => setLightbox(url)}
              type="button"
            >
              <img src={url} alt={`Scatto gara ${i + 1}`} loading="lazy" />
            </button>
          ))}
        </div>
      ) : (
        <div className="rd-state">Nessuna foto ancora caricata.</div>
      )}

      {lightbox && (
        <div className="rd-lightbox" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="" />
        </div>
      )}
    </section>
  );
}

export default function RaceDetail() {
  const { raceId } = useParams();
  const queryClient = useQueryClient();
  const { data: race, isLoading, error } = useRace(raceId);
  const { data: tracks } = useTracks();
  const { data: cars } = useCars();
  const { data: reports } = useReports({ race_id: raceId });
  const { data: driversRaw } = useDrivers({ includeRemoved: true });
  // Bug #447: race_results.driver_id (settato in fase di import, vedi
  // race-results-import/matchDriverName) è lo UUID reale del pilota
  // (drivers.id), NON driver_id/driver_code. Questa mappa è consumata
  // solo da RaceResultsSection (badge VSD/EX VSD) e va quindi indicizzata
  // per id, non per driver_id come le altre mappe di questa pagina
  // (RSVP/CrewRoster/ReportCard, che risolvono per driver_code via
  // driversRaw array + getDriverName — non toccati).
  const drivers = useMemo(() => {
    const m = {};
    (driversRaw || []).forEach(d => { m[d.id] = d; });
    return m;
  }, [driversRaw]);
  const { data: raceResultsData } = useRaceResults({ race_id: raceId });

  usePageMeta(race ? {
    title: `${race.race_name || formatTrackInfo(race.track_id, tracks)?.name || 'Gara'} — VSD Paddock`,
    description: `Risultati, classifica e best lap${race.round ? ` — Round ${race.round}` : ''} di ${race.championship || 'questa gara'} su VSD Paddock.`,
  } : {});

  function refreshRace() {
    queryClient.invalidateQueries({ queryKey: ['race', raceId] });
    queryClient.invalidateQueries({ queryKey: ['races'] });
  }

  // --- Stint endurance (UI pubblica read-only) ---
  const { driver, isStaff } = useAuth();
  const currentDriverId = driver?.driver_id ?? null;
  const isEndurance = race?.format === 'endurance';
  const { data: stintsResp } = useStints(isEndurance ? raceId : null);
  const stints = stintsResp?.stints ?? []; // passthrough adapter: unwrap già in call()
  const { data: crews = [] } = useRaceCrews(isEndurance ? raceId : null);

  const hasOfficialResults = (raceResultsData?.results?.length || 0) > 0;

  if (isLoading) {
    return (
      <div className="page">
        <div className="page-header">
          <Link to="/race" className="page-eyebrow">← RACE HUB</Link>
        </div>
        <div className="rd-state">Caricamento gara…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <div className="page-header">
          <Link to="/race" className="page-eyebrow">← RACE HUB</Link>
        </div>
        <div className="rd-state rd-state-error">Errore: {error.message}</div>
      </div>
    );
  }

  if (!race) {
    return (
      <div className="page">
        <div className="page-header">
          <Link to="/race" className="page-eyebrow">← RACE HUB</Link>
        </div>
        <div className="rd-state">Gara non trovata.</div>
      </div>
    );
  }

  const trackInfo = formatTrackInfo(race.track_id, tracks);
  const carInfo = formatCarInfo(race.car_id, cars);
  const statusKey = (race.status || '').toLowerCase();
  const statusLabel = STATUS_LABELS[statusKey] || (race.status || '—').toUpperCase();

  const classification = Array.isArray(reports)
    ? reports
        .map(r => ({ ...r, _pos: Number(r.finish_position) }))
        .filter(r => !isNaN(r._pos) && r._pos > 0)
        .sort((a, b) => a._pos - b._pos)
    : [];

  return (
    <div className="page">
      <div className="page-header rd-page-header-scenic">
        <TrackKerbBackdrop color={trackAccentColor(race.track_id)} />
        <Link to="/race" className="page-eyebrow">← RACE HUB</Link>
        <div className="rd-title-row">
          <h1 className="page-title">{race.race_name || 'Gara'}</h1>
          <span className={`rd-status rd-status-${statusKey}`}>{statusLabel}</span>
        </div>
        {(race.championship || race.round) && (
          <p className="page-sub">
            {race.championship}
            {race.round ? ` — Round ${race.round}` : ''}
          </p>
        )}
        {statusKey === 'scheduled' && (
          <AddToCalendarButton race={race} trackName={trackInfo?.name} />
        )}
      </div>

        {isStaff && (
          <StatusControl race={race} onUpdated={refreshRace} />
        )}

        {race.format === 'endurance' && (
          <RequireTier minTier="staff">
            <div className="rd-admin-tools">
              <Link
                to={`/admin/race/${race.race_id}/stints`}
                className="rd-admin-btn"
              >
                🛠 Gestisci stint
              </Link>
            </div>
          </RequireTier>
        )}

      <section className="rd-info-card">
        <div className="rd-info-grid">
          <div className="rd-info-item">
            <div className="rd-info-label">Tracciato</div>
            <div className="rd-info-value">
              {trackInfo.name}
              {trackInfo.sim && <span className="rd-sim-badge">{trackInfo.sim}</span>}
            </div>
          </div>

         {race.poster_url && (
        <div className="rd-hero">
          <img
            src={race.poster_url}
            alt=""
            onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }}
          />
        </div>
      )}

          <div className="rd-info-item">
            <div className="rd-info-label">Vettura</div>
            <div className="rd-info-value">
              {carInfo.name}
              {carInfo.sim && <span className="rd-sim-badge">{carInfo.sim}</span>}
              {carInfo.category && <span className="rd-cat-badge">{carInfo.category}</span>}
            </div>
          </div>

          <div className="rd-info-item">
            <div className="rd-info-label">Data</div>
            <div className="rd-info-value">{formatRaceDate(race.date)}</div>
          </div>

          <div className="rd-info-item">
            <div className="rd-info-label">Durata</div>
            <div className="rd-info-value">{formatDuration(race.duration_minutes)}</div>
          </div>

          {race.format && (
            <div className="rd-info-item">
              <div className="rd-info-label">Formato</div>
              <div className="rd-info-value">{race.format}</div>
            </div>
          )}

          {race.weather && (
            <div className="rd-info-item">
              <div className="rd-info-label">Meteo</div>
              <div className="rd-info-value">{race.weather}</div>
            </div>
          )}

          {race.broadcast_url && (
            <div className="rd-info-item">
              <div className="rd-info-label">Diretta</div>
              <div className="rd-info-value">
                <a href={race.broadcast_url} target="_blank" rel="noopener noreferrer" className="rd-link">Apri broadcast</a>
              </div>
            </div>
          )}
        </div>

        {race.notes && (
          <div className="rd-notes">
            <div className="rd-info-label">Note</div>
            <div className="rd-notes-text">{race.notes}</div>
          </div>
        )}
      </section>

      {/* Conferma presenza — solo gare ancora da correre, ai piloti loggati */}
      {statusKey === 'scheduled' && (
        <RequireTier minTier="pilot_vsd" fallback={<LoginPrompt feature="la conferma di presenza" compact />}>
          <RaceRSVP
            raceId={raceId}
            currentDriverId={currentDriverId}
            drivers={driversRaw}
            getDriverName={getDriverName}
          />
        </RequireTier>
      )}

      {/* Riepilogo animato (podio, pilota VSD della gara) — solo se ci sono risultati */}
      <RaceRecap raceId={raceId} drivers={drivers} />

      {/* Risultati Ufficiali — appare solo se ci sono righe in RaceResults */}
      {/* Rapporto personale del pilota (solo se ha corso questa gara) */}
      <MyRaceReport raceId={raceId} />

      <RaceResultsSection raceId={raceId} drivers={drivers} />

      {/* Debrief (VSD Lab): numbers from official results, pilots only */}
      {statusKey === 'completed' && hasOfficialResults && (
        <RequireTier minTier="pilot_vsd">
          <RaceDebrief raceId={raceId} drivers={driversRaw} />
        </RequireTier>
      )}

      {/* Equipaggi — solo se la gara ha più vetture VSD (es. 8h Daytona).
          Con un equipaggio solo l'informazione è già ovvia dagli stint,
          niente da mostrare in più: nessun cambiamento sulle gare normali. */}
      {isEndurance && crews.length > 0 && (
        <RequireTier minTier="pilot_vsd">
          <CrewRoster crews={crews} drivers={driversRaw} getDriverName={getDriverName} />
        </RequireTier>
      )}

      {/* Piano Stint — gare endurance, visibile ai piloti loggati (read-only) */}
      {isEndurance && stints.length > 0 && (
        <RequireTier minTier="pilot_vsd">
          <StintTimeline
            stints={stints}
            drivers={driversRaw}
            currentDriverId={currentDriverId}
            getDriverName={getDriverName}
            formatDuration={formatDuration}
            formatLapMs={formatLapMs}
          />
        </RequireTier>
      )}

      {/* Classifica derivata dai reports — fallback per gare senza risultati ufficiali */}
      {statusKey === 'completed' && !hasOfficialResults && (
        <section className="rd-section">
          <h2 className="rd-section-title">Classifica</h2>
          {classification.length === 0 ? (
            <div className="rd-state">Nessun risultato disponibile.</div>
          ) : (
            <div className="rd-table-wrap">
              <table className="rd-classification-table">
                <thead>
                  <tr>
                    <th className="rd-th-pos">Pos</th>
                    <th>Pilota</th>
                  </tr>
                </thead>
                <tbody>
                  {classification.map((r, i) => (
                    <tr key={r.report_id || `${r.driver_id}-${i}`}>
                      <td className="rd-pos">{r._pos}</td>
                      <td>{getDriverName(r.driver_id, driversRaw)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {statusKey === 'completed' && (
        <section className="rd-section">
          <h2 className="rd-section-title">Race Reports</h2>
          <RequireTier
            minTier="pilot_vsd"
            fallback={<LoginPrompt feature="i Race Reports dei piloti" />}
          >
            {classification.length > 0 ? (
              <div className="rd-reports-list">
                {classification.map(r => (
                  <ReportCard key={r.report_id || r.driver_id} report={r} drivers={driversRaw} />
                ))}
              </div>
            ) : (
              <div style={{ color: 'rgba(255,255,255,0.4)', padding: '16px 0' }}>
                Nessun report pubblicato per questa gara.
              </div>
            )}
          </RequireTier>
        </section>
      )}

      {/* Segnalazione incidenti — form unificato (#396-#400), gara fissa */}
      <IncidentReportSection
        mode="race"
        raceId={race.race_id}
        eyebrow="Direzione Gara"
        title="Proteste"
      />

      <GallerySection race={race} isStaff={isStaff} onUpdated={refreshRace} />
    </div>
  );
}