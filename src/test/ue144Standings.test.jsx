import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import UE144 from '../pages/UE144';
import { raceCircuitName } from '../hooks/useSeason';

const row = (name, cls, points) => ({
  position: 1, driver_name_external: name, display_name: name, car_class: cls,
  total_points: points, races_count: 1, wins: 0, podiums: 0, best_finish: 1,
});
const one = (cls, name, points) => ({ class_name: cls, standings: [row(name, cls, points)] });

vi.mock('../hooks/useSeason', async (importOriginal) => ({
  ...(await importOriginal()),
  useSeason: () => ({
    championship: { id: 'c1', season: '2026', status: 'completed' },
    seasons: [],
    races: [{ race_id: 'R2', race_name: 'UE144 R2 — Imola', date: '2026-09-27', status: 'completed', details: { location: 'Imola' } }],
    roundsTotal: 1,
  }),
}));
vi.mock('../hooks/useChampionshipStandings', () => ({
  useChampionshipStandings: () => ({
    isLoading: false,
    data: {
      championship: { notes: 'Titolo Hypercar non assegnato.' },
      rounds: [{ race_id: 'R2' }],
      classes: [
        one('Hypercar - Hypercar', 'Hyper Driver', 0),
        { class_name: 'LMGT3 - LMGT3', standings: [row('Gt Driver', 'LMGT3 - LMGT3', 101), row('Gt Second', 'LMGT3 - LMGT3', 71)] },
        one('LMP2 ELMS - LMP2', 'Proto Driver', 26),
      ],
    },
  }),
}));
vi.mock('../hooks/useRoster', () => ({ useDrivers: () => ({ data: [] }) }));
vi.mock('../hooks/useConsent', () => ({ useConsentedDriverPhoto: () => null }));

describe('UE144 final standings and calendar', () => {
  it('opens on the largest scoring class and shows the closing statement', () => {
    render(<MemoryRouter><UE144 /></MemoryRouter>);
    expect(screen.getByText('Gt Driver')).toBeTruthy();
    expect(screen.queryByText('Hyper Driver')).toBeNull();
    expect(screen.getByText('Titolo Hypercar non assegnato.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hypercar/ }));
    expect(screen.getByText('Hyper Driver')).toBeTruthy();
  });

  it('does not repeat the round prefix, the location or the class name', () => {
    const { container } = render(<MemoryRouter><UE144 /></MemoryRouter>);
    expect(container.textContent).not.toContain('UE144 R2');
    expect(container.textContent).not.toContain('Imola · Imola');
    expect(container.textContent).not.toContain('LMGT3 - LMGT3');
  });

  it('keeps plain and legacy race names readable', () => {
    expect(raceCircuitName({ race_name: 'Clash of Classes R3 — Spa-Francorchamps' })).toBe('Spa-Francorchamps');
    expect(raceCircuitName({ race_name: 'Round 1 - Sebring' })).toBe('Sebring');
    expect(raceCircuitName({ race_name: 'Monza' })).toBe('Monza');
    expect(raceCircuitName({ race_name: 'GR86 Cup' })).toBe('GR86 Cup');
  });
});
