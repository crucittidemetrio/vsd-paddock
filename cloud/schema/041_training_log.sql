-- ═══════════════════════════════════════════════════════════
-- VSD-Paddock Cloud — Registro allenamento personale (/training)
-- ═══════════════════════════════════════════════════════════
-- Dati PERSONALI: ogni pilota vede e scrive solo le proprie righe;
-- l'admin legge tutto ma non scrive per conto di altri (stesso schema
-- di best_lap_submissions, 029). Lo staff NON ha accesso in lettura
-- alle righe altrui: la regola richiesta è "solo pilota + admin".
--
-- Le metriche (best_ms, median5_ms, stdev10_ms, valid_pct) sono
-- ricalcolate lato Edge Function (training-insights, azione log.*) dai
-- tempi grezzi in laps_ms: il client non è fonte di verità.
-- ═══════════════════════════════════════════════════════════

create table training_sessions (
  id            uuid primary key default gen_random_uuid(),
  team_id       uuid not null references teams(id) on delete cascade,
  driver_id     uuid not null references drivers(id) on delete cascade,

  sim           text not null check (sim in ('LMU', 'ACE', 'IRC')),
  track_id      text not null,
  car_id        text,
  session_date  date not null default current_date,
  kind          text not null default 'drill'
                check (kind in ('baseline', 'drill', 'time_attack', 'long_run', 'other')),
  duration_min  integer check (duration_min is null or duration_min between 1 and 720),

  -- Solo giri VALIDI, in millisecondi, nell'ordine in cui sono stati incollati.
  laps_ms       integer[] not null default '{}',
  invalid_laps  integer not null default 0 check (invalid_laps >= 0),

  -- Derivati (vedi nota in testa).
  best_ms       integer,
  median5_ms    integer,
  stdev10_ms    integer,
  valid_pct     numeric(5, 2),

  plan_week     integer check (plan_week is null or plan_week between 1 and 12),
  focus         text,
  insight       text,
  next_action   text,
  setup_note    text,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table training_sessions is 'Registro allenamento personale (un record per sessione). Visibile solo al pilota proprietario e all''admin. Metriche derivate ricalcolate dall''Edge Function training-insights da laps_ms.';

create index training_sessions_driver_date_idx on training_sessions (team_id, driver_id, session_date desc);
create index training_sessions_combo_idx on training_sessions (driver_id, sim, track_id, car_id);

create table training_profiles (
  driver_id    uuid primary key references drivers(id) on delete cascade,
  team_id      uuid not null references teams(id) on delete cascade,
  plan_start   date,
  target_pct   numeric(5, 2) check (target_pct is null or target_pct between 0 and 50),
  updated_at   timestamptz not null default now()
);

comment on table training_profiles is 'Impostazioni personali del programma di allenamento (data di inizio piano, obiettivo di divario in %). Una riga per pilota.';

-- ─── RLS ───

alter table training_sessions enable row level security;
alter table training_profiles enable row level security;

create policy "training_sessions: il pilota vede le proprie, l'admin tutte"
  on training_sessions for select
  using (
    team_id = (select current_driver_team_id())
    and (driver_id = (select current_driver_id()) or (select current_driver_is_admin()))
  );

create policy "training_sessions: il pilota inserisce le proprie"
  on training_sessions for insert
  with check (
    team_id = (select current_driver_team_id())
    and driver_id = (select current_driver_id())
  );

create policy "training_sessions: il pilota aggiorna le proprie"
  on training_sessions for update
  using (
    team_id = (select current_driver_team_id())
    and driver_id = (select current_driver_id())
  )
  with check (
    team_id = (select current_driver_team_id())
    and driver_id = (select current_driver_id())
  );

create policy "training_sessions: il pilota cancella le proprie"
  on training_sessions for delete
  using (
    team_id = (select current_driver_team_id())
    and driver_id = (select current_driver_id())
  );

create policy "training_profiles: il pilota vede il proprio, l'admin tutti"
  on training_profiles for select
  using (
    team_id = (select current_driver_team_id())
    and (driver_id = (select current_driver_id()) or (select current_driver_is_admin()))
  );

create policy "training_profiles: il pilota inserisce il proprio"
  on training_profiles for insert
  with check (
    team_id = (select current_driver_team_id())
    and driver_id = (select current_driver_id())
  );

create policy "training_profiles: il pilota aggiorna il proprio"
  on training_profiles for update
  using (
    team_id = (select current_driver_team_id())
    and driver_id = (select current_driver_id())
  )
  with check (
    team_id = (select current_driver_team_id())
    and driver_id = (select current_driver_id())
  );

-- Privilegi: stesso criterio di 004_harden_privileges — nessun accesso
-- anonimo; l'accesso reale passa dalle policy sopra (authenticated) o
-- dall'Edge Function con service role.
revoke all on training_sessions from anon;
revoke all on training_profiles from anon;
grant select, insert, update, delete on training_sessions to authenticated;
grant select, insert, update on training_profiles to authenticated;
