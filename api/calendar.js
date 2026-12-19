// Calendario sincronizzabile (19/12/2026): /api/calendar?t=<token personale>
// restituisce un feed iCal (.ics) con le gare del team per Google Calendar,
// Apple Calendario, Outlook. Il token si genera dal profilo pilota.
export const config = { runtime: 'edge' };

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

const esc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const dt = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const fold = line => line.length <= 74 ? line : line.match(/.{1,74}/g).join('\r\n ');

export default async function handler(request) {
  const url = new URL(request.url);
  const token = url.searchParams.get('t') || '';
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response('Link calendario non valido', { status: 400 });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/calendar_feed`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
  });
  const data = res.ok ? await res.json() : null;
  if (!data) return new Response('Link calendario scaduto o non valido', { status: 404 });

  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VSD Paddock//Calendario gare//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc('VSD Paddock · gare')}`, 'X-WR-TIMEZONE:Europe/Rome', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
  ];
  const stamp = dt(Date.now());
  for (const e of data.events || []) {
    const start = new Date(e.start);
    const end = new Date(start.getTime() + (Number(e.minutes) || 120) * 60000);
    const mark = e.rsvp === 'confirmed' ? '✅ ' : '';
    lines.push(
      'BEGIN:VEVENT', `UID:${e.uid}@vsd-paddock`, `DTSTAMP:${stamp}`, `DTSTART:${dt(start)}`, `DTEND:${dt(end)}`,
      fold(`SUMMARY:${esc(mark + e.title)}`),
      fold(`DESCRIPTION:${esc([e.sim, e.location, e.rsvp ? `La tua risposta: ${e.rsvp}` : 'Conferma la presenza sul Paddock', e.url].filter(Boolean).join('\n'))}`),
      e.location ? fold(`LOCATION:${esc(e.location)}`) : null,
      `URL:${e.url}`, 'STATUS:CONFIRMED',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Gara tra un\'ora', 'TRIGGER:-PT1H', 'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.filter(Boolean).join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="vsd-paddock.ics"', 'Cache-Control': 'public, max-age=900' },
  });
}
