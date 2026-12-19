import { describe, it, expect } from 'vitest';
import { buildResultsDriverMap, isExVsdAtRace } from '../utils/resultsDriverMap';

const ex = { id: 'uuid-1', driver_id: 'VSD005', driver_code: 'VSD005', is_ex_vsd: true };

describe('buildResultsDriverMap', () => {
  it('resolves rows that carry the driver_code (current race-results-list)', () => {
    expect(buildResultsDriverMap([ex]).VSD005?.is_ex_vsd).toBe(true);
  });

  it('still resolves rows that carry the internal UUID', () => {
    expect(buildResultsDriverMap([ex])['uuid-1']).toBe(ex);
  });

  it('handles empty or missing input', () => {
    expect(buildResultsDriverMap(undefined)).toEqual({});
    expect(buildResultsDriverMap([null])).toEqual({});
  });
});

describe('isExVsdAtRace', () => {
  const left = { is_ex_vsd: true, removed_at: '2026-12-19T22:10:00Z' };

  it('keeps the VSD badge on races run before leaving', () => {
    expect(isExVsdAtRace(left, '2026-12-02')).toBe(false);
  });

  it('counts a same-day race as VSD', () => {
    expect(isExVsdAtRace(left, '2026-12-19')).toBe(false);
  });

  it('shows EX VSD on races after leaving', () => {
    expect(isExVsdAtRace(left, '2027-01-10')).toBe(true);
  });

  it('falls back to current status without dates', () => {
    expect(isExVsdAtRace({ is_ex_vsd: true }, '2026-12-02')).toBe(true);
    expect(isExVsdAtRace(left, '')).toBe(true);
  });

  it('is false for active drivers', () => {
    expect(isExVsdAtRace({ is_ex_vsd: false }, '2026-12-02')).toBe(false);
    expect(isExVsdAtRace(undefined, '2026-12-02')).toBe(false);
  });
});
