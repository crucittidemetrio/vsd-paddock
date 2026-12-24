// Conversione e punteggio dei file risultati (19/12/2026).
// - Formato nativo dei server Assetto Corsa EVO ("car_standings",
//   "driver_standings", "time_standings", "laps") → formato LMU
//   [{carClass, result:[...]}] già gestito dall'import.
// - Punti da regolamento (championships.points_rules) quando il file non
//   contiene già i punti.

const gkey = g => (g ? `${g.a}:${g.b}` : '');

export function isAceNative(d) {
  return !!d && !Array.isArray(d) && Array.isArray(d.driver_standings) && Array.isArray(d.drivers) && Array.isArray(d.laps);
}

/** Converte un file server ACE in formato LMU. Ritorna { data, info }. */
export function convertAceNative(d, { carClass = 'GT3' } = {}) {
  const isQuali = /quali/i.test(d.session_type || '');
  const byGuid = Object.fromEntries(d.drivers.map(x => [gkey(x.guid), x]));
  const lapsBy = {};
  for (const l of d.laps) {
    const k = gkey(l.driver_key);
    (lapsBy[k] ||= []).push(l);
  }
  const rows = d.driver_standings.map((g, i) => {
    const k = gkey(g);
    const drv = byGuid[k] || {};
    const laps = lapsBy[k] || [];
    const valid = laps.filter(l => (l.flags === 1 || l.flags === 2 || l.flags === 6 || l.flags === 5) && l.time > 0);
    const best = laps.length > 1 && valid.length ? Math.min(...valid.map(l => l.time)) : 0;
    const name = [drv.first_name, drv.last_name].filter(Boolean).join(' ').trim() || drv.nickname || `Pilota ${i + 1}`;
    return { id: name, carNum: null, car: '', totalLaps: laps.length, bestLap: best, totalTime: Number(d.time_standings?.[i]) || 0 };
  });
  let result;
  if (isQuali) {
    result = rows.filter(r => r.totalLaps > 0)
      .sort((a, b) => (a.bestLap || 9e9) - (b.bestLap || 9e9))
      .map(({ totalTime: _t, ...r }) => r);
  } else {
    const leader = rows[0];
    result = rows.map((r, i) => {
      const dns = r.totalLaps === 0 && !r.totalTime;
      const dnf = !dns && i > 0 && leader && (r.totalTime < leader.totalTime * 0.95);
      return { position: i + 1, ...r, pointsGiven: 0, penaltyPoints: null, pointTotal: 0, dnf, dns };
    });
  }
  return {
    data: [{ carClass, result }],
    info: { track: [d.track_name, d.track_layout_name].filter(Boolean).join(' '), session: isQuali ? 'qualifying' : 'race', drivers: result.length },
  };
}

// ── Risultati XML dei server LMU / rFactor 2 (24/12/2026) ──
// <rFactorXML><RaceResults> con <TrackVenue>, <DateTime>/<TimeString> e una
// sessione <Race> o <Qualify> piena di <Driver>. Convertiti nello stesso
// formato LMU [{carClass, result}] (tempi in millisecondi).
export function isLmuXml(text) {
  return typeof text === 'string' && /<rFactorXML|<RaceResults/i.test(text.slice(0, 4000));
}

export function convertLmuXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('XML non leggibile');
  const rr = doc.querySelector('RaceResults');
  if (!rr) throw new Error('XML senza <RaceResults>');
  const txt = (el, tag) => el.querySelector(`:scope > ${tag}`)?.textContent?.trim() ?? '';
  const num = (el, tag) => { const v = parseFloat(txt(el, tag)); return Number.isFinite(v) ? v : 0; };
  const session = rr.querySelector(':scope > Race') || rr.querySelector(':scope > Qualify') || rr.querySelector(':scope > Qualify1');
  if (!session) throw new Error('XML senza sessione di gara o qualifica');
  const isRace = session.tagName === 'Race';
  const byClass = new Map();
  for (const d of session.querySelectorAll(':scope > Driver')) {
    const cls = txt(d, 'CarClass') || 'Unknown';
    const laps = num(d, 'Laps');
    const status = txt(d, 'FinishStatus');
    const row = {
      id: txt(d, 'Name'),
      carNum: txt(d, 'CarNumber') || null,
      car: txt(d, 'VehicleName') || txt(d, 'CarType'),
      totalLaps: laps,
      bestLap: Math.round(num(d, 'BestLapTime') * 1000) || 0,
      _classPos: num(d, 'ClassPosition') || num(d, 'Position') || 999,
    };
    if (isRace) {
      Object.assign(row, {
        totalTime: Math.round(num(d, 'FinishTime') * 1000) || 0,
        pointsGiven: 0, penaltyPoints: null, pointTotal: 0,
        dns: laps === 0,
        dnf: laps > 0 && /DNF|DQ/i.test(status),
      });
    }
    if (!byClass.has(cls)) byClass.set(cls, []);
    byClass.get(cls).push(row);
  }
  const data = [...byClass.entries()].map(([carClass, rows]) => {
    const result = isRace
      ? rows.sort((a, b) => a._classPos - b._classPos).map((r, i) => { const { _classPos: _cp, ...x } = r; return { position: i + 1, ...x }; })
      : rows.filter(r => r.totalLaps > 0).sort((a, b) => (a.bestLap || 9e9) - (b.bestLap || 9e9)).map(({ _classPos: _cp, ...x }) => x);
    return { carClass, result };
  });
  const ts = num(rr, 'DateTime');
  return {
    data,
    info: {
      track: [txt(rr, 'TrackVenue'), txt(rr, 'TrackCourse')].filter(Boolean).join(' · '),
      date: ts ? new Date(ts * 1000).toISOString().slice(0, 10) : (txt(rr, 'TimeString').slice(0, 10).replace(/\//g, '-') || null),
      session: isRace ? 'race' : 'qualifying',
    },
  };
}

/** Suffisso di classe suggerito dal nome file (server/split dei campionati). */
export function suggestClassSuffix(fileName = '') {
  const m = fileName.toUpperCase().match(/PLATINUM|(?<![A-Z])PLA(?![A-Z])|GOLD|SILVER|BRONZE|(?<![A-Z])PRO-?AM(?![A-Z])|(?<![A-Z])PRO(?![A-Z])|(?<![A-Z])AM(?![A-Z])/);
  if (!m) return '';
  const t = m[0].replace('-', '');
  return { PLA: 'PLATINUM', PROAM: 'PRO/AM' }[t] || t;
}

/** True se nessun risultato di gara ha punti nel file. */
export function hasNoPoints(lmu) {
  return lmu.every(g => (g.result || []).every(r => !Number(r.pointsGiven) && !Number(r.pointTotal)));
}

/**
 * Applica la tabella punti a un file LMU di gara (per classe).
 * rules: { race:[25,18,...], fastest_lap:2, min_distance_pct:50 }
 */
export function applyPointsRules(lmu, rules) {
  if (!rules || !Array.isArray(rules.race) || !rules.race.length) return { data: lmu, applied: false };
  const minPct = Number(rules.min_distance_pct) || 0;
  const fl = Number(rules.fastest_lap) || 0;
  const data = lmu.map(g => {
    const res = (g.result || []).map(r => ({ ...r }));
    const leaderLaps = Math.max(0, ...res.map(r => Number(r.totalLaps) || 0));
    const classified = res.filter(r => !r.dns && !r.dnf && r.position != null &&
      (!minPct || (Number(r.totalLaps) || 0) >= leaderLaps * minPct / 100));
    classified.sort((a, b) => a.position - b.position);
    classified.forEach((r, i) => { r.pointsGiven = Number(rules.race[i]) || 0; });
    if (fl) {
      const withLap = res.filter(r => Number(r.bestLap) > 0 && classified.includes(r));
      if (withLap.length) {
        const f = withLap.reduce((a, b) => (Number(b.bestLap) < Number(a.bestLap) ? b : a));
        f.pointsGiven = (f.pointsGiven || 0) + fl;
      }
    }
    res.forEach(r => { r.pointsGiven = r.pointsGiven || 0; r.pointTotal = r.pointsGiven - (Number(r.penaltyPoints) || 0); });
    return { ...g, result: res };
  });
  return { data, applied: true };
}
