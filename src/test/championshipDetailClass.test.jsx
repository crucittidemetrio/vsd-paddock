import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ChampionshipDetail from '../pages/ChampionshipDetail';

const state = vi.hoisted(() => ({ status: 'completed' }));

const row = (name, points) => ({
  position: 1, driver_name_external: name, display_name: name,
  total_points: points, races_count: 1, wins: 0, podiums: 0, best_finish: 1, dnfs: 0,
});

vi.mock('../hooks/useChampionshipStandings', () => ({
  useChampionshipStandings: () => ({
    isLoading: false,
    refetch: () => {},
    data: {
      championship: { id: 'c1', name: 'Test Cup', season: '2026', status: state.status },
      rounds: [{ race_id: 'R1', race_name: 'Imola', date: '2026-09-27', round: 1, status: 'completed' }],
      points_configured: false,
      classes: [
        { class_name: 'Hypercar', standings: [row('Hyper Driver', 0)] },
        { class_name: 'LMGT3', standings: [row('Gt Driver', 101), row('Gt Second', 71)] },
      ],
    },
  }),
  useChampionshipProgression: () => ({ data: null }),
}));
vi.mock('../hooks/useRoster', () => ({ useDrivers: () => ({ data: [] }) }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ isStaff: false, driver: null }) }));
vi.mock('../hooks/useConsent', () => ({ useConsentedDriverPhoto: () => null }));

const renderPage = () => render(<MemoryRouter><ChampionshipDetail /></MemoryRouter>);

describe('ChampionshipDetail default class', () => {
  it('opens a completed championship on its largest scoring class', () => {
    state.status = 'completed';
    renderPage();
    expect(screen.getByText('Gt Second')).toBeTruthy();
    expect(screen.queryByText('Hyper Driver')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Hypercar/ }));
    expect(screen.getByText('Hyper Driver')).toBeTruthy();
  });

  it('keeps the first class while the championship is running', () => {
    state.status = 'active';
    renderPage();
    expect(screen.getByText('Hyper Driver')).toBeTruthy();
    expect(screen.queryByText('Gt Second')).toBeNull();
  });
});
