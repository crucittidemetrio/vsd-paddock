// ═══════════════════════════════════════════════════════════
// VSD-Paddock Cloud — training.insights (porting fedele di
// apps-script/TrainingInsights.js, handleTrainingInsights)
// ═══════════════════════════════════════════════════════════
// Dashboard di allenamento calcolata a runtime da best_laps — nessuna
// tabella dedicata, stesso principio di Records.js/Academy.js.
//
// "Giro di allenamento" = session_type 'practice' o 'time_trial' —
// qualifica/gara NON conta come allenamento anche se il giro finisce
// comunque in best_laps.
//
// Il record squadra per pista (riferimento per il gap) è calcolato su
// TUTTI i session_type (stesso criterio di Records.js), non solo
// quelli di allenamento.
//
// DIFFERENZA dal sorgente: "VSD001" hardcoded → drivers.is_system_account
// (stesso principio già applicato in academy-ranking/records-team).
//
// Auth: qualsiasi membro del team loggato (fedele: ctx.driver_id
// richiesto, stesso gate di records.team).
//
// FIX #331 (stesso pattern di #329/#330): best_laps.driver_id è lo
// UUID interno, ma il frontend si aspetta il codice pilota — driver_code
// aggiunto alla select drivers e usato per alias driver_id/
// team_best_driver_id nell'output finale. Il calcolo interno (isCurrentTesserato,
// raggruppamento byDriver, teamBestByTrack) resta sull'id interno,
// stabile e non ambiguo — solo l'output è aliasato.
// ═══════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Fallback token legacy (#331 fix, 20/09/2026 — vedi nota completa in
// cloud/functions/social-manager/index.ts): nessun pilota reale ha mai
// una sessione Supabase reale, solo il token legacy Discord OAuth via
// Apps Script. Stesso pattern già usato per le 19 Edge Function di
// #334 e per il dispatcher social-manager.
const LEGACY_API_URL = 'https://script.google.com/macros/s/AKfycbyMXxEjZfm5EIsGUnKxpwtBtoeR4hwMG7Pl8ZESF8yG569SS0aIdsWqyu9PdBgR14vLiA/exec';

async function resolveLegacyDriver(serviceClient: any, legacyToken: string | undefined) {
  if (!legacyToken) return null;
  try {
    const r = await fetch(LEGACY_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'auth.verify', token: legacyToken, payload: {} }),
    });
    const j = await r.json();
    const driverCode = j?.ok && j.data?.valid ? j.data?.driver?.driver_id : null;
    if (!driverCode) return null;
    const { data: d } = await serviceClient
      .from('drivers')
      .select('id, team_id, role, display_name, driver_code')
      .eq('driver_code', driverCode)
      .maybeSingle();
    if (!d) return null;
    return { ...d, role: j.data.driver.role || d.role };
  } catch {
    return null;
  }
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const TRAINING_SESSION_TYPES = ['practice', 'time_trial'];
const TRAINING_WINDOW_7D_MS = 7 * 24 * 60 * 60 * 1000;
const TRAINING_WINDOW_30D_MS = 30 * 24 * 60 * 60 * 1000;

function parseDate(value: unknown): Date | null {
  if (!value) return null;
  const d = new Date(value as string);
  return isNaN(d.getTime()) ? null : d;
}


const LOG_SIMS = ['LMU', 'ACE', 'IRC'];
const LOG_KINDS = ['baseline', 'drill', 'time_attack', 'long_run', 'race', 'other'];
const MIN_LAP_MS = 20_000;
const MAX_LAP_MS = 1_200_000;
const MAX_LAPS_PER_SESSION = 500;

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

function stdev(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1);
  return Math.round(Math.sqrt(variance));
}

// Metriche derivate (devono restare allineate a src/utils/trainingMetrics.js):
//  best    = giro più veloce
//  median5 = mediana dei 5 giri più veloci (ritmo "pulito")
//  stdev10 = deviazione standard dei 10 giri più veloci (costanza)
//  valid%  = giri validi / (validi + invalidi)
function computeMetrics(lapsMs: number[], invalidLaps: number) {
  const sorted = [...lapsMs].sort((a, b) => a - b);
  const total = lapsMs.length + invalidLaps;
  return {
    best_ms: sorted.length ? sorted[0] : null,
    median5_ms: median(sorted.slice(0, 5)),
    stdev10_ms: stdev(sorted.slice(0, 10)),
    valid_pct: total > 0 ? Math.round((lapsMs.length / total) * 10000) / 100 : null,
  };
}

function cleanText(v: unknown, max = 2000): string | null {
  if (v === undefined || v === null) return null;
  const t = String(v).trim();
  return t ? t.slice(0, max) : null;
}

// Stint riepilogato dal plugin SimHub VSD Hybrid (schema 042). Si salvano
// solo i campi noti, come numeri: il client non è fonte di verità.
const MAX_LOCKS = 3000;
const LAP_FIELDS = ['n', 'ms', 'soc_start', 'soc_end', 'soc_min', 'soc_max', 'nrg', 'fuel', 'map_start', 'map_end', 'bias', 'tc', 'track_temp', 'wet'];
const LOCK_FIELDS = ['lap', 'm', 'kmh', 's', 'brake'];

function pickNumbers(row: any, fields: string[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const f of fields) {
    const n = row?.[f] === null || row?.[f] === undefined ? NaN : Number(row[f]);
    out[f] = Number.isFinite(n) ? n : null;
  }
  return out;
}

function cleanTelemetry(t: any): { error?: string; value?: any } {
  if (!t || typeof t !== 'object') return { error: 'Dati dello stint non validi' };
  const key = String(t.import_key || '');
  if (!/^\d{8}_\d{6}$/.test(key)) return { error: 'Identificativo dello stint non valido' };
  const laps = Array.isArray(t.laps) ? t.laps : [];
  const locks = Array.isArray(t.locks) ? t.locks : [];
  if (!laps.length || laps.length > MAX_LAPS_PER_SESSION) return { error: 'Numero di giri dello stint non valido' };
  if (locks.length > MAX_LOCKS) return { error: 'Troppi bloccaggi nello stint' };
  return {
    value: {
      v: 1,
      import_key: key,
      raw_track: cleanText(t.raw_track, 120),
      raw_car: cleanText(t.raw_car, 120),
      has_locks: Boolean(t.has_locks),
      laps: laps.map((l: any) => ({
        ...pickNumbers(l, LAP_FIELDS),
        complete: l?.complete === true, valid: l?.valid === true, pit: l?.pit === true,
      })),
      locks: locks.map((l: any) => ({ ...pickNumbers(l, LOCK_FIELDS), axle: l?.axle === 'R' ? 'R' : 'F' })),
    },
  };
}

function validateLogInput(input: any): { error?: string; value?: any } {
  const sim = String(input?.sim || '').toUpperCase();
  if (!LOG_SIMS.includes(sim)) return { error: 'Simulatore non valido' };
  const trackId = cleanText(input?.track_id, 120);
  if (!trackId) return { error: 'Pista obbligatoria' };
  const kind = input?.kind ? String(input.kind) : 'drill';
  if (!LOG_KINDS.includes(kind)) return { error: 'Tipo sessione non valido' };

  const date = input?.session_date ? String(input.session_date).slice(0, 10) : new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date).getTime())) return { error: 'Data non valida' };

  const rawLaps = Array.isArray(input?.laps_ms) ? input.laps_ms : [];
  if (rawLaps.length > MAX_LAPS_PER_SESSION) return { error: 'Troppi giri (max ' + MAX_LAPS_PER_SESSION + ')' };
  const laps: number[] = [];
  for (const x of rawLaps) {
    const n = Math.round(Number(x));
    if (!Number.isFinite(n) || n < MIN_LAP_MS || n > MAX_LAP_MS) return { error: 'Tempo sul giro fuori range: ' + x };
    laps.push(n);
  }

  const invalid = Math.round(Number(input?.invalid_laps ?? 0));
  if (!Number.isFinite(invalid) || invalid < 0 || invalid > 1000) return { error: 'Giri non validi: valore errato' };

  let duration: number | null = null;
  if (input?.duration_min !== undefined && input?.duration_min !== null && input?.duration_min !== '') {
    duration = Math.round(Number(input.duration_min));
    if (!Number.isFinite(duration) || duration < 1 || duration > 720) return { error: 'Durata non valida (1-720 min)' };
  }
  let week: number | null = null;
  if (input?.plan_week !== undefined && input?.plan_week !== null && input?.plan_week !== '') {
    week = Math.round(Number(input.plan_week));
    if (!Number.isFinite(week) || week < 1 || week > 12) return { error: 'Settimana piano non valida (1-12)' };
  }

  // Assente quando si modifica una sessione dal modulo: in quel caso la
  // colonna non va toccata, altrimenti si perderebbe lo stint importato.
  let telemetry: any;
  if (input?.telemetry !== undefined && input?.telemetry !== null) {
    const t = cleanTelemetry(input.telemetry);
    if (t.error) return { error: t.error };
    telemetry = t.value;
  }

  return {
    value: {
      ...(telemetry ? { telemetry } : {}),
      sim,
      track_id: trackId,
      car_id: cleanText(input?.car_id, 120),
      session_date: date,
      kind,
      duration_min: duration,
      laps_ms: laps,
      invalid_laps: invalid,
      plan_week: week,
      focus: cleanText(input?.focus, 300),
      insight: cleanText(input?.insight),
      next_action: cleanText(input?.next_action),
      setup_note: cleanText(input?.setup_note),
      ...computeMetrics(laps, invalid),
    },
  };
}

async function handleLogAction(action: string, payload: any, me: any) {
  // Client service-role: RLS bypassata → la proprietà è imposta qui.
  const db: any = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const isAdmin = me.role === 'admin';

  if (action === 'training.log.list') {
    let targetId = me.id;
    if (isAdmin && payload?.driver_code) {
      const { data: t } = await db.from('drivers').select('id').eq('team_id', me.team_id).eq('driver_code', String(payload.driver_code)).maybeSingle();
      if (!t) return json({ ok: false, error: 'Pilota non trovato' }, 404);
      targetId = t.id;
    }
    const { data: sessions, error } = await db
      .from('training_sessions')
      .select('*')
      .eq('team_id', me.team_id)
      .eq('driver_id', targetId)
      .order('session_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) return json({ ok: false, error: error.message }, 400);
    const { data: profile } = await db.from('training_profiles').select('plan_start, target_pct').eq('driver_id', targetId).maybeSingle();

    const { data: ds } = await db
      .from('drivers')
      .select('id, driver_code, display_name, status, removed_at, is_system_account')
      .eq('team_id', me.team_id);
    const driversById: Record<string, any> = {};
    (ds ?? []).forEach((d: any) => { driversById[d.id] = d; });

    // Reference times per (sim, track, car): fastest lap of the OTHER active
    // pilots (same convention as the gap in the progress table) plus the
    // pilot's own best in best_laps (all session types). Same visibility as
    // records.team: lap times are team-wide, training notes stay private.
    const refMap = new Map<string, any>();
    (sessions ?? []).forEach((s: any) => {
      if (!s.car_id) return;
      refMap.set(`${s.sim}|${s.track_id}|${s.car_id}`, {
        sim: s.sim, track_id: s.track_id, car_id: s.car_id,
        own_best_ms: null, ref_best_ms: null, ref_best_display: null, ref_driver_name: null,
      });
    });
    if (refMap.size) {
      const refs = [...refMap.values()];
      const { data: lapRows } = await db
        .from('best_laps')
        .select('driver_id, sim, track_id, car_id, lap_time_ms, lap_time_display')
        .eq('team_id', me.team_id)
        .in('track_id', [...new Set(refs.map((r: any) => r.track_id))])
        .in('car_id', [...new Set(refs.map((r: any) => r.car_id))])
        .limit(5000);
      (lapRows ?? []).forEach((l: any) => {
        const r = refMap.get(`${l.sim}|${l.track_id}|${l.car_id}`);
        const ms = Number(l.lap_time_ms);
        if (!r || !ms || ms <= 0) return;
        if (l.driver_id === targetId) {
          if (r.own_best_ms == null || ms < r.own_best_ms) r.own_best_ms = ms;
          return;
        }
        const d = driversById[l.driver_id];
        if (!d || d.is_system_account || d.removed_at || d.status !== 'active') return;
        if (r.ref_best_ms == null || ms < r.ref_best_ms) {
          r.ref_best_ms = ms;
          r.ref_best_display = l.lap_time_display || null;
          r.ref_driver_name = d.display_name || d.driver_code;
        }
      });
    }

    let pilots: any[] | null = null;
    if (isAdmin) {
      pilots = (ds ?? [])
        .filter((d: any) => !d.is_system_account && !d.removed_at && d.status === 'active')
        .map((d: any) => ({ driver_id: d.driver_code, display_name: d.display_name }))
        .sort((a: any, b: any) => a.display_name.localeCompare(b.display_name));
    }
    return json({
      ok: true,
      data: {
        is_admin: isAdmin,
        read_only: targetId !== me.id,
        driver_code: payload?.driver_code && isAdmin ? String(payload.driver_code) : me.driver_code,
        sessions: sessions ?? [],
        profile: profile ?? { plan_start: null, target_pct: null },
        references: [...refMap.values()],
        pilots,
      },
    });
  }

  if (action === 'training.log.save') {
    const v = validateLogInput(payload?.session);
    if (v.error) return json({ ok: false, error: v.error }, 400);
    const row = { ...v.value, updated_at: new Date().toISOString() };
    const id = payload?.session?.id ? String(payload.session.id) : null;
    if (id) {
      const { data, error } = await db
        .from('training_sessions')
        .update(row)
        .eq('id', id)
        .eq('driver_id', me.id) // solo le proprie, anche per l'admin
        .eq('team_id', me.team_id)
        .select()
        .maybeSingle();
      if (error) return json({ ok: false, error: error.message }, 400);
      if (!data) return json({ ok: false, error: 'Sessione non trovata' }, 404);
      return json({ ok: true, data });
    }
    const { data, error } = await db
      .from('training_sessions')
      .insert({ ...row, team_id: me.team_id, driver_id: me.id })
      .select()
      .single();
    if (error?.code === '23505') return json({ ok: false, error: 'Stint già importato' }, 409);
    if (error) return json({ ok: false, error: error.message }, 400);
    return json({ ok: true, data });
  }

  if (action === 'training.log.delete') {
    const id = payload?.id ? String(payload.id) : null;
    if (!id) return json({ ok: false, error: 'id mancante' }, 400);
    const { data, error } = await db
      .from('training_sessions')
      .delete()
      .eq('id', id)
      .eq('driver_id', me.id)
      .eq('team_id', me.team_id)
      .select('id');
    if (error) return json({ ok: false, error: error.message }, 400);
    if (!data?.length) return json({ ok: false, error: 'Sessione non trovata' }, 404);
    return json({ ok: true, data: { id } });
  }

  if (action === 'training.profile.save') {
    const start = payload?.plan_start ? String(payload.plan_start).slice(0, 10) : null;
    if (start && (!/^\d{4}-\d{2}-\d{2}$/.test(start) || isNaN(new Date(start).getTime()))) return json({ ok: false, error: 'Data non valida' }, 400);
    let target: number | null = null;
    if (payload?.target_pct !== undefined && payload?.target_pct !== null && payload?.target_pct !== '') {
      target = Number(payload.target_pct);
      if (!Number.isFinite(target) || target < 0 || target > 50) return json({ ok: false, error: 'Obiettivo non valido (0-50%)' }, 400);
    }
    const { data, error } = await db
      .from('training_profiles')
      .upsert({ driver_id: me.id, team_id: me.team_id, plan_start: start, target_pct: target, updated_at: new Date().toISOString() })
      .select('plan_start, target_pct')
      .single();
    if (error) return json({ ok: false, error: error.message }, 400);
    return json({ ok: true, data });
  }

  return json({ ok: false, error: 'Azione sconosciuta: ' + action }, 400);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const payload = await req.json().catch(() => ({}));
    const authHeader = req.headers.get('Authorization');
    let supabase: any = null;
    let me: any = null;

    if (authHeader) {
      supabase = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: meRow } = await supabase
          .from('drivers')
          .select('id, team_id, role, display_name, driver_code')
          .eq('auth_user_id', user.id)
          .maybeSingle();
        me = meRow || null;
      }
    }

    if (!me) {
      const legacyServiceClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      const legacyMe = await resolveLegacyDriver(legacyServiceClient, payload?.legacy_token);
      if (legacyMe) {
        me = legacyMe;
        supabase = legacyServiceClient;
      }
    }

    if (!me) return json({ ok: false, error: 'Auth richiesto' }, 401);

    const action = payload?.action ? String(payload.action) : 'training.insights';
    if (action !== 'training.insights') return await handleLogAction(action, payload, me);
    const isAdmin = me.role === 'admin';

    const sim = payload?.sim ? String(payload.sim) : 'LMU';

    const { data: allLaps, error: lapsErr } = await supabase
      .from('best_laps')
      .select('driver_id, sim, track_id, lap_time_ms, lap_time_display, session_type, set_date')
      .eq('team_id', me.team_id)
      .eq('sim', sim);
    if (lapsErr) return json({ ok: false, error: lapsErr.message }, 400);

    const { data: drivers, error: driversErr } = await supabase
      .from('drivers')
      .select('id, driver_code, display_name, status, removed_at, is_system_account')
      .eq('team_id', me.team_id);
    if (driversErr) return json({ ok: false, error: driversErr.message }, 400);
    const driverMap: Record<string, any> = {};
    (drivers ?? []).forEach((d: any) => { driverMap[d.id] = d; });

    const { data: races, error: racesErr } = await supabase
      .from('races')
      .select('race_id, race_name, sim, status, date, track_id')
      .eq('team_id', me.team_id)
      .eq('sim', sim)
      .eq('status', 'scheduled');
    if (racesErr) return json({ ok: false, error: racesErr.message }, 400);

    function isCurrentTesserato(driverId: string): boolean {
      const d = driverMap[driverId];
      if (!d) return false;
      if (d.is_system_account) return false;
      if (d.removed_at) return false;
      return d.status === 'active';
    }

    function driverCode(driverId: string): string {
      return driverMap[driverId]?.driver_code || driverId;
    }

    const simLaps = (allLaps ?? []).filter((l: any) => {
      if (!l.driver_id || !l.sim || !l.track_id) return false;
      const ms = Number(l.lap_time_ms);
      if (!ms || ms <= 0) return false;
      return isCurrentTesserato(l.driver_id);
    });

    const teamBestByTrack: Record<string, { ms: number; display: string; driver_id: string }> = {};
    simLaps.forEach((l: any) => {
      const ms = Number(l.lap_time_ms);
      if (!teamBestByTrack[l.track_id] || ms < teamBestByTrack[l.track_id].ms) {
        teamBestByTrack[l.track_id] = { ms, display: l.lap_time_display || '', driver_id: l.driver_id };
      }
    });

    const trainingLaps = simLaps.filter((l: any) => TRAINING_SESSION_TYPES.includes(l.session_type));

    const now = new Date();
    const cutoff7 = new Date(now.getTime() - TRAINING_WINDOW_7D_MS);
    const cutoff30 = new Date(now.getTime() - TRAINING_WINDOW_30D_MS);

    const byDriver: Record<string, any> = {};
    function ensureDriver(driverId: string) {
      if (!byDriver[driverId]) {
        byDriver[driverId] = {
          driver_id: driverId,
          display_name: driverMap[driverId]?.display_name || driverId,
          laps_7d: 0,
          laps_30d: 0,
          last_session_date: null as Date | null,
          bestByTrack: {} as Record<string, { ms: number; display: string }>,
          lapsByTrack: {} as Record<string, number>,
        };
      }
      return byDriver[driverId];
    }

    trainingLaps.forEach((l: any) => {
      const entry = ensureDriver(l.driver_id);
      const d = parseDate(l.set_date);
      if (d) {
        if (d >= cutoff30) entry.laps_30d++;
        if (d >= cutoff7) entry.laps_7d++;
        if (!entry.last_session_date || d > entry.last_session_date) entry.last_session_date = d;
      }
      const ms = Number(l.lap_time_ms);
      const tid = l.track_id;
      if (!entry.bestByTrack[tid] || ms < entry.bestByTrack[tid].ms) {
        entry.bestByTrack[tid] = { ms, display: l.lap_time_display || '' };
      }
      entry.lapsByTrack[tid] = (entry.lapsByTrack[tid] || 0) + 1;
    });

    (drivers ?? []).forEach((d: any) => {
      if (isCurrentTesserato(d.id)) ensureDriver(d.id);
    });

    // PRIVACY: i non-admin vedono solo la propria riga (allenamenti personali).
    const visibleDrivers = Object.values(byDriver).filter((e: any) => isAdmin || e.driver_id === me.id);
    const driverSummaries = visibleDrivers
      .map((entry: any) => {
        const tracks = Object.keys(entry.bestByTrack)
          .map((tid) => {
            const pb = entry.bestByTrack[tid];
            const teamBest = teamBestByTrack[tid];
            return {
              track_id: tid,
              personal_best_ms: pb.ms,
              personal_best_display: pb.display,
              team_best_ms: teamBest ? teamBest.ms : null,
              team_best_driver_id: teamBest ? driverCode(teamBest.driver_id) : null,
              laps: entry.lapsByTrack[tid] || 0,
            };
          })
          .sort((a, b) => b.laps - a.laps);

        return {
          driver_id: driverCode(entry.driver_id),
          display_name: entry.display_name,
          laps_7d: entry.laps_7d,
          laps_30d: entry.laps_30d,
          last_session_date: entry.last_session_date ? entry.last_session_date.toISOString() : null,
          tracks,
        };
      })
      .sort((a: any, b: any) => b.laps_7d - a.laps_7d || b.laps_30d - a.laps_30d || a.display_name.localeCompare(b.display_name));

    const nowMs = now.getTime();
    const upcomingSimRaces = (races ?? [])
      .filter((r: any) => { const d = parseDate(r.date); return d && d.getTime() > nowMs; })
      .sort((a: any, b: any) => (parseDate(a.date) as Date).getTime() - (parseDate(b.date) as Date).getTime());
    const nextRace = upcomingSimRaces.length > 0 ? upcomingSimRaces[0] : null;

    const requestedTrackId = payload?.track_id ? String(payload.track_id) : null;
    const readinessTrackId = requestedTrackId || (nextRace && (nextRace as any).track_id) || null;

    let readiness: any = null;
    if (readinessTrackId) {
      readiness = visibleDrivers
        .map((entry: any) => ({
          driver_id: driverCode(entry.driver_id),
          display_name: entry.display_name,
          laps_on_track: entry.lapsByTrack[readinessTrackId] || 0,
        }))
        .sort((a: any, b: any) => b.laps_on_track - a.laps_on_track);
    }

    return json({
      ok: true,
      data: {
        sim,
        generated_at: now.toISOString(),
        drivers: driverSummaries,
        next_race: nextRace ? {
          race_id: (nextRace as any).race_id,
          race_name: (nextRace as any).race_name,
          track_id: (nextRace as any).track_id,
          date: (nextRace as any).date,
        } : null,
        readiness_track_id: readinessTrackId,
        readiness,
      },
    });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
