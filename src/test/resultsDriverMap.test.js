import { describe, it, expect } from 'vitest';
import { buildResultsDriverMap } from '../utils/resultsDriverMap';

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
