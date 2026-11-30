import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import DriverProfile from '../pages/DriverProfile';

const auth = vi.hoisted(() => ({ isVsdPilot: false, isAuthenticated: false }));
const empty = vi.hoisted(() => () => ({ data: undefined }));

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ driver: null, ...auth }) }));
vi.mock('../hooks/useRoster', () => ({
  useDriver: () => ({ data: { driver_id: 'VSD999', display_name: 'Mario R.', status: 'active', join_date: '2024-01-01' }, isLoading: false }),
}));
vi.mock('../hooks/useConsent', () => ({ useConsentedDriverPhoto: () => null, useConsentSocialFlags: empty }));
vi.mock('../hooks/useBestLaps', () => ({ useBestLaps: empty }));
vi.mock('../hooks/useRaces', () => ({ useRaces: empty, useReports: empty }));
vi.mock('../hooks/useRaceResults', () => ({ useMyRecentRaceResults: empty }));
vi.mock('../hooks/useLookups', () => ({ useTracks: empty, useCars: empty }));
vi.mock('../hooks/useChampionshipsByDriver', () => ({ useChampionshipsByDriver: empty }));
vi.mock('../hooks/useSkillIndex', () => ({ useDriverSkillIndex: empty }));
vi.mock('../hooks/useAcademy', () => ({ useAcademyRanking: empty }));
vi.mock('../hooks/usePageMeta', () => ({ usePageMeta: () => {} }));
vi.mock('../components/shared/TrackPhotoBackdrop', () => ({ default: () => null }));
vi.mock('../components/profile/AdminDriverPanel', () => ({ default: () => null }));
vi.mock('../components/profile/LapProgressionChart', () => ({ default: () => null }));
vi.mock('../components/profile/SkillIndexHistoryChart', () => ({ default: () => null }));
vi.mock('../components/dashboard/MyDominantClassesWidget', () => ({ default: () => null }));

const renderAs = (over) => {
  Object.assign(auth, { isVsdPilot: false, isAuthenticated: false }, over);
  return render(<MemoryRouter><DriverProfile /></MemoryRouter>);
};

describe('DriverProfile reserved data', () => {
  it('tells visitors the data is reserved instead of showing zeros', () => {
    renderAs();
    expect(screen.getByText('Dati riservati')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Accedi con Discord' })).toBeTruthy();
    expect(screen.queryByText('Nessuna gara disputata.')).toBeNull();
    expect(screen.queryByText('Gare disputate')).toBeNull();
    expect(screen.queryByText('Vittorie')).toBeNull();
  });

  it('does not offer the login to a signed-in guest', () => {
    renderAs({ isAuthenticated: true });
    expect(screen.getByText(/sono riservati ai piloti VSD/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Accedi con Discord' })).toBeNull();
  });

  it('keeps stats and history for pilots', () => {
    renderAs({ isVsdPilot: true, isAuthenticated: true });
    expect(screen.queryByText('Dati riservati')).toBeNull();
    expect(screen.getByText('Gare disputate')).toBeTruthy();
    expect(screen.getByText('Nessuna gara disputata.')).toBeTruthy();
  });
});
