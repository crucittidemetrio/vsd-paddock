import { describe, it, expect } from 'vitest';
import {
  parseLapTime, formatLapMs, parseLapList, computeSessionMetrics, gapPct, buildProgress, planWeek, median, stdev,
  targetMs, sessionLabels, buildTrend, sessionLapRows, sortedOverlay, lapDomain,
} from './trainingMetrics';

describe('parseLapTime', () => {
  it('parses canonical, comma and sub-minute formats', () => {
    expect(parseLapTime('1:23.456')).toBe(83456);
    expect(parseLapTime('1:23,456')).toBe(83456);
    expect(parseLapTime('45.234')).toBe(45234);
    expect(parseLapTime('1:05.5')).toBe(65500);
  });
  it('rejects garbage and out-of-range values', () => {
    expect(parseLapTime('abc')).toBeNull();
    expect(parseLapTime('1:75.000')).toBeNull();
    expect(parseLapTime('5.000')).toBeNull();
    expect(parseLapTime('')).toBeNull();
  });
});

describe('formatLapMs', () => {
  it('formats m:ss.mmm', () => {
    expect(formatLapMs(83456)).toBe('1:23.456');
    expect(formatLapMs(65005)).toBe('1:05.005');
    expect(formatLapMs(null)).toBe('—');
  });
});

describe('parseLapList', () => {
  it('splits on whitespace/semicolons and reports rejects', () => {
    const r = parseLapList('1:30.100\n1:29,900; xx\n1:31.000');
    expect(r.laps).toEqual([90100, 89900, 91000]);
    expect(r.rejected).toEqual(['xx']);
  });
});

describe('metrics', () => {
  it('median and stdev basics', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(3); // round(2.5)
    expect(median([])).toBeNull();
    expect(stdev([10])).toBeNull();
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2); // sample sd ≈ 2.138
  });
  it('computes session metrics on the fastest laps only', () => {
    const laps = [90000, 90200, 90100, 90300, 90400, 95000, 99000];
    const m = computeSessionMetrics(laps, 3);
    expect(m.best_ms).toBe(90000);
    expect(m.median5_ms).toBe(90200);
    expect(m.valid_pct).toBe(70);
    expect(m.stdev10_ms).toBeGreaterThan(0);
  });
  it('handles empty sessions', () => {
    expect(computeSessionMetrics([], 0)).toEqual({ best_ms: null, median5_ms: null, stdev10_ms: null, valid_pct: null });
  });
});

describe('gapPct', () => {
  it('returns percent vs reference', () => {
    expect(gapPct(101000, 100000)).toBeCloseTo(1, 5);
    expect(gapPct(100000, 0)).toBeNull();
    expect(gapPct(null, 100)).toBeNull();
  });
});

describe('buildProgress', () => {
  it('groups by combo and computes delta first→last', () => {
    const rows = [
      { sim: 'LMU', track_id: 'imola', car_id: 'a', session_date: '2026-12-10', best_ms: 105000 },
      { sim: 'LMU', track_id: 'imola', car_id: 'a', session_date: '2026-12-01', best_ms: 107000 },
      { sim: 'ACE', track_id: 'imola', car_id: null, session_date: '2026-12-02', best_ms: 108000 },
      { sim: 'LMU', track_id: 'fuji', car_id: 'a', session_date: '2026-12-02', best_ms: null },
    ];
    const p = buildProgress(rows);
    expect(p).toHaveLength(2);
    const lmu = p.find((x) => x.sim === 'LMU');
    expect(lmu.count).toBe(2);
    expect(lmu.delta_ms).toBe(-2000);
    expect(lmu.best_ever_ms).toBe(105000);
  });
});

describe('planWeek', () => {
  it('maps dates to plan weeks capped at 12', () => {
    const start = '2026-12-01';
    expect(planWeek(start, new Date('2026-12-01T10:00:00'))).toBe(1);
    expect(planWeek(start, new Date('2026-12-08T10:00:00'))).toBe(2);
    expect(planWeek(start, new Date('2027-06-01T10:00:00'))).toBe(12);
    expect(planWeek(start, new Date('2026-11-20T10:00:00'))).toBeNull();
    expect(planWeek(null)).toBeNull();
  });
});

describe('chart builders', () => {
  const s1 = { id: 'a', session_date: '2026-12-09', best_ms: 105514, median5_ms: 106405, stdev10_ms: 817, valid_pct: '62.50', laps_ms: [107088, 106405, 107221, 105514, 105533] };
  const s2 = { id: 'b', session_date: '2026-12-09', created_at: '2026-12-09T22:00:00Z', best_ms: 105200, median5_ms: 105600, stdev10_ms: 400, valid_pct: 90, laps_ms: [105900, 105200, 105600] };
  const s3 = { id: 'c', session_date: '2026-12-11', best_ms: 104900, median5_ms: 105300, stdev10_ms: 300, valid_pct: 95, laps_ms: [105300, 104900] };

  it('targetMs applies the gap target over the reference', () => {
    expect(targetMs(103493, 0.9)).toBe(104424);
    expect(targetMs(null, 0.9)).toBeNull();
    expect(targetMs(103493, null)).toBeNull();
    expect(targetMs(103493, '')).toBeNull();
  });

  it('sessionLabels disambiguates sessions on the same day', () => {
    expect(sessionLabels([s1, s2, s3])).toEqual(['09/12', '09/12·2', '11/12']);
  });

  it('buildTrend orders sessions, converts sigma to seconds and computes gaps', () => {
    const rows = buildTrend([s3, s2, s1], 103493);
    expect(rows.map(r => r.id)).toEqual(['a', 'b', 'c']);
    expect(rows[0].sigma).toBe(0.817);
    expect(rows[0].validPct).toBe(62.5);
    expect(rows[0].gapBest).toBeCloseTo(1.953, 2);
    expect(buildTrend([s1], null)[0].gapBest).toBeNull();
  });

  it('sessionLapRows keeps entry order and flags the best lap', () => {
    const rows = sessionLapRows(s1);
    expect(rows.map(r => r.lap)).toEqual([1, 2, 3, 4, 5]);
    expect(rows.filter(r => r.isBest).map(r => r.ms)).toEqual([105514]);
    expect(sessionLapRows(null)).toEqual([]);
  });

  it('sortedOverlay sorts each session ascending and keeps the latest ones', () => {
    const { rows, series } = sortedOverlay([s1, s2, s3], 10, 2);
    expect(series.map(x => x.label)).toEqual(['09/12', '11/12']);
    expect(rows[0]).toEqual({ rank: 1, s0: 105200, s1: 104900 });
    expect(rows[2].s1).toBeNull();
  });

  it('lapDomain pads and rounds to 100 ms and ignores nulls', () => {
    expect(lapDomain([105514, null, 103493, 107221])).toEqual([103100, 107600]);
    expect(lapDomain([null])).toEqual(['auto', 'auto']);
  });
});
