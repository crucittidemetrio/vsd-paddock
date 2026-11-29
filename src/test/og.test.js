// @vitest-environment node
import { readFileSync } from 'node:fs';
import { cwd } from 'node:process';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const indexHtml = readFileSync(resolve(cwd(), 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const championship = {
  id: 'cup 1', name: 'Cup "A" <$&>', sim: 'LMU', season: '2026', status: 'completed',
  banner_url: 'https://example.test/banner.jpg',
};

async function render(query, userAgent = 'Discordbot/2.0') {
  const { default: handler } = await import('../../api/og.js');
  const res = await handler(new Request(`https://site.test/api/og?${query}`, { headers: { 'user-agent': userAgent } }));
  return res.text();
}

describe('api/og', () => {
  let calls;

  beforeEach(() => {
    calls = [];
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
      const target = String(input);
      if (target.endsWith('/index.html')) return new Response(indexHtml);
      calls.push({ target, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ ok: true, data: { championships: [championship] } }));
    }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('builds the championship preview from Supabase, with escaped values', async () => {
    const html = await render('route=championship-detail&id=cup%201');
    expect(calls).toEqual([{ target: 'https://db.test/functions/v1/championships-list', body: { team_slug: 'vsd' } }]);
    expect(html).toContain('<title>Cup &quot;A&quot; &lt;$&amp;&gt; — VSD Paddock</title>');
    expect(html).toContain('content="Campionato LMU stagione 2026 concluso.');
    expect(html).toContain('<meta property="og:image" content="https://example.test/banner.jpg" />');
    expect(html).toContain('<meta property="og:url" content="https://vsd-paddock.vercel.app/championships/cup%201" />');
    expect(html).not.toContain('og:image:width');
  });

  it('does not query the backend for real visitors', async () => {
    const html = await render('route=championship-detail&id=cup%201', 'Mozilla/5.0');
    expect(calls).toEqual([]);
    expect(html).toBe(indexHtml);
  });

  it('keeps the default tags for an unknown championship', async () => {
    expect(await render('route=championship-detail&id=missing')).toBe(indexHtml);
  });

  // Guards the exact-match contract between index.html and DEFAULTS.
  it('replaces every default tag on a static route', async () => {
    const html = await render('route=ue144');
    expect(html).not.toContain('Italian Sim Racing Team</title>');
    expect(html).not.toContain('og-image.jpg');
    expect(html).not.toContain('Multi-sim (LMU, iRacing, ACE)');
    expect(html).toContain('content="1536"');
  });
});
