import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import UE144 from '../pages/UE144';

const season = vi.hoisted(() => ({ current: null }));

vi.mock('../hooks/useSeason', async (importOriginal) => ({
  ...(await importOriginal()),
  useSeason: () => ({
    championship: season.current,
    seasons: season.current ? [season.current] : [],
    races: [
      { race_id: 'R5', race_name: 'Monza', date: '2026-11-08', status: 'completed' },
      { race_id: 'R6', race_name: 'Le Mans', date: '2026-11-22', status: 'cancelled' },
    ],
    roundsTotal: 2,
  }),
}));
vi.mock('../hooks/useChampionshipStandings', () => ({ useChampionshipStandings: () => ({ data: null, isLoading: false }) }));
vi.mock('../hooks/useRoster', () => ({ useDrivers: () => ({ data: [] }) }));
vi.mock('../hooks/useConsent', () => ({ useConsentedDriverPhoto: () => null }));
vi.mock('../components/shared/IncidentReportSection', () => ({ default: () => <div>modulo-proteste</div> }));

const renderPage = () => render(<MemoryRouter><UE144 /></MemoryRouter>);

describe('UE144 page by season status', () => {
  beforeEach(() => { season.current = null; });

  it('closes registration and protests once the season is completed', () => {
    season.current = { id: 'chmp-lmu-ultimate-endurance-144-2026', season: '2026', status: 'completed' };
    const { container } = renderPage();
    expect(screen.queryByText(/Iscri/)).toBeNull();
    expect(screen.queryByText(/Aperto a tutti/)).toBeNull();
    expect(screen.queryByText('modulo-proteste')).toBeNull();
    expect(screen.getByText('La stagione 2026 è conclusa')).toBeTruthy();
    expect(screen.getByText(/potrebbe tornare con una nuova stagione/)).toBeTruthy();
    expect(screen.getByText(/Round annullato/)).toBeTruthy();
    expect(screen.getByText(/1 round disputati/)).toBeTruthy();
    expect(container.querySelector('a[href="/championships/chmp-lmu-ultimate-endurance-144-2026"]')).toBeTruthy();
    expect(container.querySelector('a[href*="thesimgrid"]')).toBeNull();
  });

  it('never links a new season to the previous SimGrid page', () => {
    season.current = { id: 'new-season', season: '2027', status: 'upcoming' };
    const { container } = renderPage();
    expect(screen.getByText('Iscrizioni — prossimamente')).toBeTruthy();
    expect(screen.getByText('modulo-proteste')).toBeTruthy();
    expect(container.querySelector('a[href*="thesimgrid"]')).toBeNull();
  });

  it('shows neither registration nor closing copy while loading', () => {
    renderPage();
    expect(screen.queryByRole('link', { name: /Iscriviti/ })).toBeNull();
    expect(screen.queryByText(/è conclusa/)).toBeNull();
  });
});
