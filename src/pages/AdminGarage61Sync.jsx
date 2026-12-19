import { useQuery } from '@tanstack/react-query';
import { useSyncGarage61 } from '../hooks/useSyncGarage61';
import { getSupabaseClient } from '../api/supabaseClient';
import styles from './AdminImportStandings.module.css';

export default function AdminGarage61Sync() {
  const syncMutation = useSyncGarage61();
  // Stato del sync automatico (19/12/2026): ultimo giro, avanzamento,
  // pausa per rate limit, ultimo giro importato.
  const statusQuery = useQuery({
    queryKey: ['garage61Status', syncMutation.isSuccess],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc('garage61_status');
      if (error) throw error;
      return data;
    },
  });
  const st = statusQuery.data || {};
  const s2 = st.status || {};
  const pausedUntil = s2.retry_until && new Date(s2.retry_until) > new Date() ? new Date(s2.retry_until) : null;
  const fmt = (iso) => (iso ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

  async function handleSync() {
    try {
      await syncMutation.mutateAsync();
    } catch {
      // error reso via mutation state
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Sync Garage61 — iRacing</h1>
        <p className={styles.subtitle}>
          Importa i best lap iRacing puliti del team VSD da Garage61.
          Operazione idempotente: i lap già presenti vengono saltati via dedup.
          Le auto non ancora a catalogo vengono aggiunte come bozza nel catalogo.
          Garage61 limita le chiamate: se il giro non si chiude in una volta,
          riprende dal punto salvato. Gira anche in automatico ogni 15 minuti.
          Può richiedere fino a 2 minuti.
        </p>
      </header>

      <section className={styles.card}>
        <p className={styles.label}><strong>Stato del sync automatico</strong></p>
        <div className={styles.statsRow}>
          <div className={styles.stat}>
            <div className={styles.statValue}>{fmt(st.last_full_cycle)}</div>
            <div className={styles.statLabel}>Ultimo giro completo</div>
          </div>
          <div className={styles.stat}>
            <div className={styles.statValue}>{s2.total ? `${s2.pos ?? 0}/${s2.total}` : '—'}</div>
            <div className={styles.statLabel}>Piste lette nel giro in corso</div>
          </div>
          <div className={styles.stat}>
            <div className={styles.statValue}>{fmt(st.last_lap?.at)}</div>
            <div className={styles.statLabel}>Ultimo giro importato ({st.last_lap?.total ?? 0} in totale)</div>
          </div>
          <div className={styles.stat}>
            <div className={styles.statValue}>{st.drivers_with_iracing ?? '—'} / {st.tracks_mapped ?? '—'}</div>
            <div className={styles.statLabel}>Piloti con ID iRacing / piste mappate</div>
          </div>
        </div>
        {pausedUntil && (
          <p className={styles.label}>⏸ Garage61 ha chiesto una pausa (limite richieste): si riprende da solo alle {pausedUntil.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.</p>
        )}
        {!pausedUntil && s2.error && <p className={styles.label}>Ultimo avviso: {s2.error}</p>}
        {(s2.idle_cycles || 0) >= 3 && (
          <p className={styles.label}>Nessun giro iRacing nuovo negli ultimi {s2.idle_cycles} giri completi: il controllo passa a ogni 12 ore per non consumare il limite di Garage61. Torna ogni 3 ore appena arrivano giri nuovi.</p>
        )}
      </section>

      <section className={styles.card}>
        <p className={styles.label}>
          Pull dei lap puliti per tutti i tracks IRC mappati.
          Quando incontra auto non presenti nel catalogo VSD,
          il sync ne aggiunge una bozza al tab Cars del sheet
          (car_id, sim, car_name, garage61_id pre-popolati).
          Tu completi <code>manufacturer</code>, <code>category</code> e <code>race_class</code> nel sheet
          quando hai 30 secondi. Al sync successivo le auto saranno
          matchate automaticamente e i lap importati.
        </p>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={handleSync}
            disabled={syncMutation.isPending || !!pausedUntil}
          >
            {syncMutation.isPending ? 'Sync in corso… (fino a 2 min)' : 'Avvia Sync Garage61'}
          </button>
        </div>
      </section>

      {syncMutation.isSuccess && (
        <section className={styles.cardSuccess}>
          <h2>{syncMutation.data.cycleComplete ? '✅ Sync completato' : `⏳ Sync parziale — piste ${syncMutation.data.tracksProcessed}/${syncMutation.data.totalTracks}`}</h2>
          <div className={styles.statsRow}>
            <div className={styles.stat}>
              <div className={styles.statValue}>{syncMutation.data.imported ?? 0}</div>
              <div className={styles.statLabel}>Lap importati</div>
            </div>
            <div className={styles.stat}>
              <div className={styles.statValue}>{syncMutation.data.skippedDedup ?? 0}</div>
              <div className={styles.statLabel}>Già presenti</div>
            </div>
            <div className={styles.stat}>
              <div className={styles.statValue}>{syncMutation.data.unmappedCarsDrafted ?? 0}</div>
              <div className={styles.statLabel}>Auto draftate</div>
            </div>
            <div className={styles.stat}>
              <div className={styles.statValue}>{syncMutation.data.tracksProcessed ?? 0}</div>
              <div className={styles.statLabel}>Piste lette</div>
            </div>
            <div className={styles.stat}>
              <div className={styles.statValue}>{syncMutation.data.newRecords ?? 0}</div>
              <div className={styles.statLabel}>Nuovi record</div>
            </div>
          </div>

          {syncMutation.data.sessionTypeDistributionAll
            && Object.keys(syncMutation.data.sessionTypeDistributionAll).length > 0 && (
            <div className={styles.classBlock}>
              <h3 className={styles.className}>
                Distribuzione session_type — tutti i lap Garage61 (team)
              </h3>
              <p className={styles.muted}>
                Include anche i lap già presenti/dedup, non solo quelli importati ora.
              </p>
              <ol className={styles.kvList}>
                {Object.entries(syncMutation.data.sessionTypeDistributionAll)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => (
                    <li key={type}>
                      <span className={styles.driverName}>{type}</span>
                      <span className={styles.points}>{count}</span>
                    </li>
                  ))}
              </ol>
            </div>
          )}

          {syncMutation.data.sessionTypeDistribution
            && Object.keys(syncMutation.data.sessionTypeDistribution).length > 0 && (
            <div className={styles.classBlock}>
              <h3 className={styles.className}>Distribuzione session_type — importati in questo sync</h3>
              <ol className={styles.kvList}>
                {Object.entries(syncMutation.data.sessionTypeDistribution)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => (
                    <li key={type}>
                      <span className={styles.driverName}>{type}</span>
                      <span className={styles.points}>{count}</span>
                    </li>
                  ))}
              </ol>
            </div>
          )}

          {syncMutation.data.unmappedCarsDraftedList?.length > 0 && (
            <div className={styles.classBlock}>
              <h3 className={styles.className}>
                ✏️ Auto draftate nel catalogo
                <span className={styles.muted}> · {syncMutation.data.unmappedCarsDraftedList.length}</span>
              </h3>
              <p className={styles.muted}>
                Aggiunte come bozza al tab Cars del sheet. Apri il sheet,
                completa <code>manufacturer</code>, <code>category</code> e <code>race_class</code> per ognuna,
                poi rilancia il sync per importare i lap.
              </p>
              <ol className={styles.kvList}>
                {syncMutation.data.unmappedCarsDraftedList.map(c => (
                  <li key={c.garage61_id}>
                    <span className={styles.driverName}>{c.name}</span>
                    <span className={styles.points}>{c.car_id}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {syncMutation.data.unmappedDrivers?.length > 0 && (
            <div className={styles.classBlock}>
              <h3 className={styles.className}>
                Pilots Garage61 senza mapping VSD
                <span className={styles.muted}> · {syncMutation.data.unmappedDrivers.length}</span>
              </h3>
              <p className={styles.muted}>
                Pilots che hanno guidato in sessioni con il team ma non sono nel roster VSD,
                oppure piloti VSD con <code>iracing_id</code> mancante o errato.
                Verifica nel tab Drivers e correggi se necessario.
              </p>
              <ol className={styles.kvList}>
                {syncMutation.data.unmappedDrivers.map(d => (
                  <li key={d.slug}>
                    <span className={styles.driverName}>{d.name}</span>
                    <span className={styles.points}>{d.slug}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {!syncMutation.data.cycleComplete && syncMutation.data.rateLimited && (
            <p className={styles.muted}>
              ⏸ Garage61 ha messo in pausa le richieste (limite di chiamate).
              Il punto raggiunto è salvato: il sync automatico (ogni 15 min) riprende
              da lì, oppure rilancia tu tra 2 minuti.
            </p>
          )}
          {syncMutation.data.errors > 0 && !syncMutation.data.rateLimited && (
            <div className={styles.error}>
              ⚠ Sync interrotto: {syncMutation.data.firstError || 'errore sconosciuto'}.
              Il punto raggiunto è salvato, al prossimo giro riprende da lì.
            </div>
          )}
        </section>
      )}

      {syncMutation.isError && (
        <div className={styles.error}>
          ❌ {syncMutation.error.message}
        </div>
      )}
    </div>
  );
}
