// VSD-Paddock Cloud — consent.status (porting di apps-script/Consent.js)
// Self-service: il pilota legge il proprio consenso per CONSENT_VERSION.
// Auth: sessione Supabase o token legacy (#334). Contratto di uscita
// {has_current, record, consent_version} allineato a ConsentForm.jsx (v3).
// #469: sorgente recuperato dal deploy live (v17) e versionato.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CONSENT_VERSION = 'v1-2026-08-08';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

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
      .select('id, team_id, driver_code, role')
      .eq('driver_code', driverCode)
      .maybeSingle();
    if (!d) return null;
    return { id: d.id, team_id: d.team_id, role: j.data.driver.role || d.role };
  } catch {
    return null;
  }
}

function toRecord(consent: any) {
  if (!consent) return null;
  return {
    consent_id: consent.id,
    consent_version: consent.consent_version,
    birth_date: consent.birth_date,
    is_minor: consent.is_minor,
    site_consent: consent.site_consent,
    social_consent: consent.social_consent,
    full_name_consent: consent.full_name_consent,
    parent_name: consent.parent_name,
    parent_email: consent.parent_email,
    parent_declared: consent.parent_declared,
    accepted_at: consent.accepted_at,
    updated_at: consent.updated_at,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const payload = await req.json().catch(() => ({}));

    let me: { id: string; team_id: string; role: string } | null = null;
    const authHeader = req.headers.get('Authorization');
    if (authHeader) {
      const userClient = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user } } = await userClient.auth.getUser();
      if (user) {
        const { data: d } = await serviceClient
          .from('drivers')
          .select('id, team_id, role')
          .eq('auth_user_id', user.id)
          .maybeSingle();
        if (d) me = d;
      }
    }
    if (!me) me = await resolveLegacyDriver(serviceClient, payload?.legacy_token);
    if (!me) return json({ ok: false, error: 'Login richiesto' }, 401);

    const { data: consent, error } = await serviceClient
      .from('consents')
      .select('*')
      .eq('team_id', me.team_id)
      .eq('driver_id', me.id)
      .eq('consent_version', CONSENT_VERSION)
      .maybeSingle();
    if (error) return json({ ok: false, error: error.message }, 400);

    // The caller's own registered name, shown as a preview before opting in.
    const { data: own } = await serviceClient
      .from('drivers').select('real_name').eq('id', me.id).maybeSingle();

    return json({
      ok: true,
      data: {
        has_current: !!consent,
        record: toRecord(consent),
        consent_version: CONSENT_VERSION,
        full_name: String(own?.real_name || '').trim(),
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

