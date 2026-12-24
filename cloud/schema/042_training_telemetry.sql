-- ═══════════════════════════════════════════════════════════
-- 042 — Registro allenamento: stint importati dal plugin VSD Hybrid
-- ═══════════════════════════════════════════════════════════
-- Additiva: le sessioni esistenti restano invariate (telemetry = null).
--
-- telemetry (jsonb) contiene il riepilogo per giro e i bloccaggi letti
-- dai CSV del plugin; la forma è validata dalla Edge Function
-- training-insights (cleanTelemetry), non dal database.
-- Le policy RLS di 041 coprono già la nuova colonna: dati personali,
-- visibili solo al pilota proprietario e all'admin.
-- ═══════════════════════════════════════════════════════════

alter table training_sessions add column if not exists telemetry jsonb;

comment on column training_sessions.telemetry is 'Riepilogo stint dal plugin SimHub VSD Hybrid (giri, batteria, NRG, bloccaggi). Null per le sessioni inserite a mano.';

-- Nuovo tipo "gara": gli stint importati possono venire da una gara.
alter table training_sessions drop constraint if exists training_sessions_kind_check;
alter table training_sessions add constraint training_sessions_kind_check
  check (kind in ('baseline', 'drill', 'time_attack', 'long_run', 'race', 'other'));

-- Lo stesso stint non può entrare due volte.
create unique index if not exists training_sessions_import_key_idx
  on training_sessions (driver_id, (telemetry ->> 'import_key'))
  where telemetry is not null;
