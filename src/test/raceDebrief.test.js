import { describe, it, expect } from 'vitest';
import { buildRaceDebrief } from '../utils/raceDebrief';

const row = (o) => ({
  session_type: 'race', sim: 'LMU', track_id: 'spa', set_date: '2026-12-01',
  car_class: 'GT3', dnf: false, dns: false, is_vsd_driver: false, driver_id: '',
  ...o,
});

// R2 is the race under test; R1 is an earlier race on the same track.
const results = [
  row({ result_id: 'a', race_id: 'R2', driver_id: 'VSD001', is_vsd_driver: true, finish_position: 3, best_lap_ms: 101000, total_laps: 20 }),
  row({ result_id: 'b', race_id: 'R2', driver_id: 'VSD002', is_vsd_driver: true, finish_position: 5, best_lap_ms: 102000, total_laps: 19 }),
  row({ result_id: 'c', race_id: 'R2', driver_name_external: 'Rival', finish_position: 1, best_lap_ms: 100000, total_laps: 20 }),
  row({ result_id: 'd', race_id: 'R2', driver_name_external: 'Slow', finish_position: 7, best_lap_ms: 103000, total_laps: 18, dnf: true }),
  row({ result_id: 'e', race_id: 'R2', car_class: 'LMP2', driver_name_external: 'Proto', finish_position: 2, best_lap_ms: 90000, total_laps: 22 }),
  row({ result_id: 'q', race_id: 'R2', session_type: 'qualifying', driver_id: 'VSD001', is_vsd_driver: true, best_lap_ms: 99000 }),
  row({ result_id: 'h1', race_id: 'R1', set_date: '2026-10-01', driver_id: 'VSD001', is_vsd_driver: true, finish_position: 4, best_lap_ms: 102000, total_laps: 20 }),
  row({ result_id: 'h2', race_id: 'R1', set_date: '2026-10-01', driver_name_external: 'Rival', finish_position: 1, best_lap_ms: 100000, total_laps: 20 }),
  row({ result_id: 'other', race_id: 'R0', set_date: '2026-09-01', track_id: 'monza', driver_id: 'VSD001', is_vsd_driver: true, finish_position: 1, best_lap_ms: 80000, total_laps: 20 }),
];

describe('buildRaceDebrief', () => {
  const { entries, hasData } = buildRaceDebrief(results, 'R2');
  const first = entries.find((e) => e.driverId === 'VSD001');
  const second = entries.find((e) => e.driverId === 'VSD002');

  it('lists only VSD drivers of the race session', () => {
    expect(hasData).toBe(true);
    expect(entries.map((e) => e.driverId)).toEqual(['VSD001', 'VSD002']);
  });

  it('ranks within the class, not overall', () => {
    expect(first.classPosition).toBe(2); // overall P3, but the LMP2 car is another class
    expect(first.classStarters).toBe(4);
    expect(second.classPosition).toBe(3);
  });

  it('measures pace against the class best lap', () => {
    expect(first.gapMs).toBe(1000);
    expect(first.gapPct).toBeCloseTo(1.0, 5);
    expect(first.paceRank).toBe(2);
    expect(first.paceOf).toBe(4);
  });

  it('compares teammates in the same class', () => {
    expect(first.teammateGapMs).toBe(0);
    expect(second.teammateGapMs).toBe(1000);
  });

  it('counts laps down to the class winner', () => {
    expect(first.lapsDown).toBe(0);
    expect(second.lapsDown).toBe(1);
  });

  it('compares with earlier races on the same track and sim only', () => {
    expect(first.history.races).toBe(1); // monza race ignored
    expect(first.history.avgGapPct).toBeCloseTo(2.0, 5);
    expect(first.history.deltaPct).toBeCloseTo(-1.0, 5); // improved
    expect(second.history.races).toBe(0);
  });

  it('returns no data for a race without VSD drivers', () => {
    expect(buildRaceDebrief(results, 'nope').hasData).toBe(false);
  });

  it('leaves DNF drivers without a class position', () => {
    const r = buildRaceDebrief([
      ...results,
      row({ result_id: 'x', race_id: 'R2', driver_id: 'VSD003', is_vsd_driver: true, finish_position: 6, best_lap_ms: 104000, total_laps: 10, dnf: true }),
    ], 'R2');
    const dnf = r.entries.find((e) => e.driverId === 'VSD003');
    expect(dnf.dnf).toBe(true);
    expect(dnf.classPosition).toBeNull();
    expect(dnf.paceRank).toBe(5);
  });
});
