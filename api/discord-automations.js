// ═══════════════════════════════════════════════════════════
// VSD PADDOCK — Relay: automazioni del server Discord (19/12/2026)
// ═══════════════════════════════════════════════════════════
//
// Chiamato una volta al giorno da notifications-cron (check=discordAutomations).
// Il bot token vive solo su Vercel (stesso schema di discord-role-members).
//
// Azioni (tutte facoltative, nello stesso body):
//  - members:  [{ discord_id, add: [nomeRuolo], remove: [nomeRuolo] }]
//              ruoli pilota sincronizzati dal Paddock (serve "Gestisci ruoli"
//              e il ruolo del bot SOPRA i ruoli pilota)
//  - events:   [{ key, name, start, end, description, location }]
//              gare del calendario come eventi del server (serve "Gestisci eventi")
//  - forum:    [{ channel, title, content }]  post nel forum (es. forum-campionati)
//  - archiveStaleDays: n  chiude le discussioni senza messaggi da n giorni
//                     (esclusi i post fissati nei Forum)
//
// Auth: header x-discord-relay-secret = DISCORD_RELAY_SECRET.

const API = 'https://discord.com/api/v10';
const MARK = (key) => `[paddock:${key}]`;
const snowflakeTime = (id) => Number((BigInt(id) >> 22n) + 1420070400000n);
const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();

export default async function handler(request, response) {
  if (request.method !== 'POST') return response.status(405).json({ ok: false, error: 'Method not allowed' });
  const secret = process.env.DISCORD_RELAY_SECRET;
  if (!secret || request.headers['x-discord-relay-secret'] !== secret) {
    return response.status(401).json({ ok: false, error: 'Non autorizzato' });
  }
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) return response.status(500).json({ ok: false, error: 'DISCORD_BOT_TOKEN non configurato su Vercel' });
  const guild = process.env.DISCORD_GUILD_ID || '1333562217282408450';
  const headers = { Authorization: 'Bot ' + token, 'Content-Type': 'application/json', 'User-Agent': 'VSDPaddockBot (https://vsd-paddock.vercel.app, 1.0)' };
  const call = async (method, path, body) => {
    for (let i = 0; i < 3; i++) {
      const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
      if (r.status === 429) { const j = await r.json().catch(() => ({})); await new Promise((s) => setTimeout(s, (j.retry_after || 1) * 1000 + 200)); continue; }
      const text = await r.text();
      let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
      return { ok: r.ok, status: r.status, data };
    }
    return { ok: false, status: 429, data: null };
  };

  const body = request.body || {};
  const out = { ok: true };

  // ── Ruoli ──────────────────────────────────────────────
  if (Array.isArray(body.members) && body.members.length) {
    const roles = await call('GET', `/guilds/${guild}/roles`);
    const byName = new Map((roles.data || []).map((r) => [norm(r.name), r.id]));
    const res = { added: 0, removed: 0, notMember: 0, errors: [] };
    for (const m of body.members.slice(0, 200)) {
      if (!/^\d{15,22}$/.test(String(m.discord_id || ''))) continue;
      const mem = await call('GET', `/guilds/${guild}/members/${m.discord_id}`);
      if (!mem.ok) { res.notMember++; continue; }
      const has = new Set(mem.data.roles || []);
      for (const name of m.add || []) {
        const id = byName.get(norm(name)); if (!id || has.has(id)) continue;
        const r = await call('PUT', `/guilds/${guild}/members/${m.discord_id}/roles/${id}`);
        if (r.ok) res.added++; else res.errors.push(`add ${name}: ${r.status}`);
      }
      for (const name of m.remove || []) {
        const id = byName.get(norm(name)); if (!id || !has.has(id)) continue;
        const r = await call('DELETE', `/guilds/${guild}/members/${m.discord_id}/roles/${id}`);
        if (r.ok) res.removed++; else res.errors.push(`remove ${name}: ${r.status}`);
      }
    }
    res.errors = res.errors.slice(0, 10);
    out.members = res;
  }

  // ── Eventi del server dal calendario ──────────────────
  if (Array.isArray(body.events)) {
    const cur = await call('GET', `/guilds/${guild}/scheduled-events`);
    const existing = new Map();
    for (const e of cur.data || []) {
      const m = String(e.description || '').match(/\[paddock:([^\]]+)\]/);
      if (m) existing.set(m[1], e);
    }
    const res = { created: 0, updated: 0, removed: 0, errors: [] };
    const keep = new Set();
    for (const ev of body.events.slice(0, 50)) {
      keep.add(ev.key);
      const start = new Date(ev.start);
      if (isNaN(start) || start < new Date()) continue;
      const end = ev.end ? new Date(ev.end) : new Date(start.getTime() + 2 * 3600000);
      const payload = {
        name: String(ev.name).slice(0, 100),
        description: `${String(ev.description || '').slice(0, 900)}\n\n${MARK(ev.key)}`,
        scheduled_start_time: start.toISOString(),
        scheduled_end_time: end.toISOString(),
        entity_metadata: { location: String(ev.location || 'VSD Paddock').slice(0, 100) },
      };
      const prev = existing.get(ev.key);
      if (prev) {
        if (prev.scheduled_start_time !== payload.scheduled_start_time || prev.name !== payload.name) {
          const r = await call('PATCH', `/guilds/${guild}/scheduled-events/${prev.id}`, payload);
          if (r.ok) res.updated++; else res.errors.push(`patch ${ev.key}: ${r.status}`);
        }
      } else {
        const r = await call('POST', `/guilds/${guild}/scheduled-events`, { ...payload, privacy_level: 2, entity_type: 3 });
        if (r.ok) res.created++; else res.errors.push(`create ${ev.key}: ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
      }
    }
    // gare tolte o annullate sul Paddock → evento rimosso
    for (const [key, e] of existing) {
      if (!keep.has(key) && e.status === 1) {
        const r = await call('DELETE', `/guilds/${guild}/scheduled-events/${e.id}`);
        if (r.ok) res.removed++;
      }
    }
    res.errors = res.errors.slice(0, 10);
    out.events = res;
  }

  // ── Post nei forum ────────────────────────────────────
  if (Array.isArray(body.forum) && body.forum.length) {
    const chans = await call('GET', `/guilds/${guild}/channels`);
    const res = { created: 0, errors: [] };
    for (const p of body.forum.slice(0, 5)) {
      const forum = (chans.data || []).find((c) => c.type === 15 && norm(c.name).includes(norm(p.channel)));
      if (!forum) { res.errors.push(`forum ${p.channel} non trovato`); continue; }
      const r = await call('POST', `/channels/${forum.id}/threads`, { name: String(p.title).slice(0, 100), message: { content: String(p.content).slice(0, 2000) } });
      if (r.ok) res.created++; else res.errors.push(`post ${p.title}: ${r.status}`);
    }
    out.forum = res;
  }

  // ── Pulizia discussioni ferme ─────────────────────────
  if (Number(body.archiveStaleDays) > 0) {
    const act = await call('GET', `/guilds/${guild}/threads/active`);
    const limit = Date.now() - Number(body.archiveStaleDays) * 86400000;
    const res = { archived: 0, errors: 0 };
    for (const t of act.data?.threads || []) {
      const last = t.last_message_id ? snowflakeTime(t.last_message_id) : snowflakeTime(t.id);
      // Pinned forum posts (flag 2, e.g. the VSD Lab welcome) are never archived.
      if (last < limit && !t.thread_metadata?.locked && !(t.flags & 2)) {
        const r = await call('PATCH', `/channels/${t.id}`, { archived: true });
        if (r.ok) res.archived++; else res.errors++;
      }
    }
    out.threads = res;
  }

  return response.status(200).json(out);
}
