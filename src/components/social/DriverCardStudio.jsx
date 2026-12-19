import { useEffect, useMemo, useRef, useState } from 'react';
import { getSupabaseClient } from '../../api/supabaseClient';
import styles from './DriverCardStudio.module.css';

// Figurine pilota nel Social Manager (19/12/2026): stesso stile della
// brochure Paddock, disegnate su canvas e scaricabili in PNG.
// Consensi: nome sempre abbreviato; foto solo con consenso social,
// altrimenti silhouette.

const W = 1080, H = 1350;
const RAINBOW = ['#ff3b4e', '#ff8a3d', '#f6c453', '#3ddc84', '#00d9ff', '#7c6cff', '#f472b6'];
const FONT = '"Poppins","Inter","Segoe UI",system-ui,sans-serif';

function rarity(s) {
  if (s.role === 'admin') return 'TEAM PRINCIPAL';
  if (s.wins >= 3) return 'LEGGENDA';
  if (s.wins >= 1) return 'VINCITORE';
  if (s.podiums >= 1) return 'PODIO';
  if (s.races >= 1) return 'ROOKIE';
  return 'NEW ENTRY';
}

function hexPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 90);
    const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function loadImage(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function drawCard(canvas, s, opts) {
  const ctx = canvas.getContext('2d');
  canvas.width = W; canvas.height = H;
  const photo = s.avatar_url ? await loadImage(s.avatar_url) : null;
  ctx.clearRect(0, 0, W, H);

  // cornice olografica
  rr(ctx, 0, 0, W, H, 56); ctx.save(); ctx.clip();
  const g = ctx.createLinearGradient(0, 0, W * 0.6, H);
  RAINBOW.forEach((c, i) => g.addColorStop(i / (RAINBOW.length - 1), c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();

  const ix = 22, iy = 22, iw = W - 44, ih = H - 44, cx = W / 2;
  rr(ctx, ix, iy, iw, ih, 40); ctx.fillStyle = '#0b1230'; ctx.fill();
  ctx.save(); rr(ctx, ix, iy, iw, ih, 40); ctx.clip();
  // bagliore, numero gigante, linee di gara, riflesso
  const rad = ctx.createRadialGradient(cx, 460, 20, cx, 460, 470);
  rad.addColorStop(0, 'rgba(0,217,255,.22)'); rad.addColorStop(1, 'rgba(0,217,255,0)');
  ctx.fillStyle = rad; ctx.fillRect(ix, iy, iw, ih);
  ctx.font = `italic 800 560px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.05)';
  ctx.fillText(String(s.number || ''), cx + 30, 760);
  [['#ff3b4e', 0, 26], ['#f6c453', 44, 14], ['#00d9ff', 80, 32]].forEach(([c, off, lw]) => {
    ctx.strokeStyle = c; ctx.globalAlpha = 0.6; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(ix - 40, 760 + off); ctx.lineTo(ix + iw + 40, 380 + off); ctx.stroke();
  });
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,.045)';
  ctx.beginPath(); ctx.moveTo(ix + iw * 0.55, iy); ctx.lineTo(ix + iw * 0.85, iy); ctx.lineTo(ix + iw * 0.25, iy + ih); ctx.lineTo(ix - iw * 0.05, iy + ih); ctx.fill();
  ctx.restore();

  // intestazione
  ctx.fillStyle = '#00d9ff'; rr(ctx, ix + 34, iy + 34, 140, 60, 14); ctx.fill();
  ctx.fillStyle = '#0a0f1e'; ctx.font = `italic 800 34px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(opts.teamTag, ix + 104, iy + 76);
  ctx.textAlign = 'left'; ctx.fillStyle = '#93a0c0'; ctx.font = `500 20px ${FONT}`;
  ctx.fillText(opts.teamName.toUpperCase(), ix + 192, iy + 56);
  ctx.fillStyle = '#fff'; ctx.font = `700 27px ${FONT}`;
  ctx.fillText(opts.subtitle, ix + 192, iy + 88);
  if (s.number) {
    ctx.fillStyle = '#f6c453'; rr(ctx, ix + iw - 184, iy + 30, 150, 68, 34); ctx.fill();
    ctx.fillStyle = '#0a0f1e'; ctx.font = `italic 800 40px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('#' + s.number, ix + iw - 109, iy + 78);
  }
  // fascia
  ctx.fillStyle = '#ff3b4e'; ctx.fillRect(ix, iy + 120, iw, 50);
  ctx.fillStyle = '#f6c453'; ctx.fillRect(ix, iy + 170, iw / 2, 6);
  ctx.fillStyle = '#00d9ff'; ctx.fillRect(ix + iw / 2, iy + 170, iw / 2, 6);
  ctx.fillStyle = '#fff'; ctx.font = `italic 800 28px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(`STAGIONE ${opts.year}${s.main_class ? '  ·  ' + s.main_class.split(' - ')[0].toUpperCase() : ''}`, cx, iy + 156);

  // foto esagonale
  const hy = 470, hr = 235;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; hexPath(ctx, cx + 8, hy + 14, hr + 6); ctx.fill();
  hexPath(ctx, cx, hy, hr); ctx.fillStyle = '#183a5e'; ctx.fill();
  ctx.save(); hexPath(ctx, cx, hy, hr - 6); ctx.clip();
  if (photo) {
    const sc = Math.max((hr * 2) / photo.width, (hr * 2) / photo.height);
    ctx.drawImage(photo, cx - (photo.width * sc) / 2, hy - (photo.height * sc) / 2, photo.width * sc, photo.height * sc);
  } else {
    ctx.fillStyle = '#7fb3d5';
    ctx.beginPath(); ctx.arc(cx, hy - 50, 72, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, hy + 150, 135, 105, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth = 12; ctx.strokeStyle = '#f6c453'; hexPath(ctx, cx, hy, hr); ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.25)'; hexPath(ctx, cx, hy, hr - 20); ctx.stroke();
  const rar = rarity(s);
  ctx.font = `800 26px ${FONT}`; const rw = ctx.measureText(rar).width + 70;
  ctx.fillStyle = '#f6c453'; rr(ctx, cx - rw / 2, hy + hr - 26, rw, 54, 27); ctx.fill();
  ctx.fillStyle = '#0a0f1e'; ctx.fillText(rar, cx, hy + hr + 10);

  // nome
  ctx.fillStyle = '#fff'; ctx.font = `italic 800 104px ${FONT}`;
  ctx.fillText(s.name.toUpperCase(), cx, 870, iw - 80);
  ctx.fillStyle = '#00d9ff'; ctx.font = `600 24px ${FONT}`;
  ctx.fillText(['PILOTA', opts.teamName.toUpperCase(), s.nationality].filter(Boolean).join('  ·  '), cx, 914);

  // statistiche
  const stats = [[s.races, 'GARE', '#00d9ff'], [s.wins, 'VITTORIE', '#f6c453'], [s.podiums, 'PODI', '#ff8a3d'], [s.best ? 'P' + s.best : '—', 'MIGLIORE', '#7c6cff']];
  stats.forEach(([v, l, c], i) => {
    const x = ix + 30 + ((iw - 60) / 4) * (i + 0.5), y = 1010;
    hexPath(ctx, x, y, 66); ctx.fillStyle = '#111a3a'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = c; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `800 44px ${FONT}`; ctx.fillText(String(v ?? 0), x, y + 12);
    ctx.fillStyle = c; ctx.font = `600 16px ${FONT}`; ctx.fillText(l, x, y + 40);
  });

  // barre Elo / Safety
  const bar = (y, label, val, frac, c) => {
    ctx.textAlign = 'left'; ctx.fillStyle = '#93a0c0'; ctx.font = `600 20px ${FONT}`; ctx.fillText(label, ix + 46, y + 14);
    const bx = ix + 210, bw = iw - 210 - 170;
    ctx.fillStyle = '#1a2550'; rr(ctx, bx, y, bw, 16, 8); ctx.fill();
    ctx.fillStyle = c; rr(ctx, bx, y, Math.max(16, bw * Math.min(1, Math.max(0, frac))), 16, 8); ctx.fill();
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = `700 24px ${FONT}`; ctx.fillText(val, ix + iw - 46, y + 16);
    ctx.textAlign = 'center';
  };
  let y = 1110;
  if (s.elo) { bar(y, 'ELO', String(s.elo), (s.elo - 1000) / 800, '#00d9ff'); y += 40; }
  if (s.safety != null) { bar(y, 'SAFETY', String(s.safety), Number(s.safety) / 100, '#3ddc84'); y += 40; }

  // best lap
  if (s.best_lap?.time) {
    const by = Math.max(y + 6, 1196);
    ctx.fillStyle = '#121c42'; ctx.strokeStyle = 'rgba(246,196,83,.6)'; ctx.lineWidth = 2;
    rr(ctx, ix + 34, by, iw - 68, 86, 18); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = '#f6c453'; ctx.font = `600 18px ${FONT}`; ctx.fillText('BEST LAP STAGIONALE', ix + 62, by + 34);
    ctx.fillStyle = '#93a0c0'; ctx.font = `400 22px ${FONT}`; ctx.fillText(`${s.best_lap.track} · ${s.best_lap.sim}`, ix + 62, by + 66, iw - 420);
    ctx.textAlign = 'right'; ctx.fillStyle = '#00d9ff'; ctx.font = `italic 800 46px ${FONT}`; ctx.fillText(s.best_lap.time, ix + iw - 62, by + 62);
    ctx.textAlign = 'center';
  }
}

export default function DriverCardStudio({ teamName = 'VSD Racing', teamTag = 'VSD' }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [res, setRes] = useState({ year: null, list: null, err: null });
  const [code, setCode] = useState('');
  const canvasRef = useRef(null);

  useEffect(() => {
    let alive = true;
    getSupabaseClient()?.rpc('driver_card_stats', { p_year: year }).then(({ data, error }) => {
      if (alive) setRes({ year, list: error ? null : data || [], err: error ? error.message : null });
    });
    return () => { alive = false; };
  }, [year]);

  const list = useMemo(() => (res.year === year ? res.list : null), [res, year]);
  const selected = list?.find(d => d.code === code) || list?.[0] || null;

  useEffect(() => {
    if (selected && canvasRef.current) {
      drawCard(canvasRef.current, selected, { year, teamName, teamTag, subtitle: (selected.championships || []).length + ' campionati' });
    }
  }, [selected, year, teamName, teamTag]);

  function download() {
    const a = document.createElement('a');
    a.download = `figurina_${selected.code}_${year}.png`;
    a.href = canvasRef.current.toDataURL('image/png');
    a.click();
  }

  return (
    <div className={styles.studio}>
      <div className={styles.side}>
        <h2>Figurine piloti</h2>
        <p className={styles.dim}>Statistiche della stagione dai risultati del team. Nome sempre abbreviato; foto solo per chi ha dato il consenso social.</p>
        <label className={styles.field}>Stagione
          <select value={year} onChange={e => setYear(Number(e.target.value))}>
            {[0, 1, 2].map(k => new Date().getFullYear() - k).map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        {res.err && <p className={styles.error}>{res.err === 'forbidden' ? 'Riservato allo staff.' : res.err}</p>}
        {!list && !res.err && <p className={styles.dim}>Caricamento…</p>}
        <div className={styles.list}>
          {(list || []).map(d => (
            <button key={d.code} type="button" onClick={() => setCode(d.code)}
              className={d.code === selected?.code ? styles.itemOn : styles.item}>
              <span>{d.name}</span>
              <em>{d.races} gare{d.social_consent ? '' : ' · senza foto'}</em>
            </button>
          ))}
        </div>
        {selected && (
          <>
            <p className={styles.dim}>Campionati: {(selected.championships || []).join(', ') || '—'}</p>
            <button type="button" className={styles.primary} onClick={download}>Scarica PNG</button>
          </>
        )}
      </div>
      <div className={styles.preview}>
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
    </div>
  );
}
