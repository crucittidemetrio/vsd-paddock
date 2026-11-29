import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ChampionshipDetail from '../pages/ChampionshipDetail';
import { classLabel } from '../utils/standingsClasses';

const state = vi.hoisted(() => ({ status: 'completed', isStaff: false, adjustments: undefined, noRounds: false }));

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
      rounds: state.noRounds ? [] : [{ race_id: 'R1', race_name: 'Imola', date: '2026-09-27', round: 1, status: 'completed' }],
      adjustments: state.adjustments,
      points_configured: false,
      classes: [
        { class_name: 'Hypercar', standings: [row('Hyper Driver', 0)] },
        { class_name: 'LMGT3 - LMGT3', standings: [row('Gt Driver', 101), row('Gt Second', 71)] },
      ],
    },
  }),
  useChampionshipProgression: () => ({ data: null }),
}));
vi.mock('../hooks/useRoster', () => ({ useDrivers: () => ({ data: [] }) }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ isStaff: state.isStaff, driver: null }) }));
vi.mock('../hooks/useConsent', () => ({ useConsentedDriverPhoto: () => null }));

const page = () => <MemoryRouter><ChampionshipDetail /></MemoryRouter>;
const renderPage = () => render(page());
const reset = (over = {}) => Object.assign(state, { status: 'completed', isStaff: false, adjustments: undefined, noRounds: false }, over);

describe('ChampionshipDetail default class', () => {
  it('opens a completed championship on its largest scoring class', () => {
    reset();
    renderPage();
    expect(screen.getByText('Gt Second')).toBeTruthy();
    expect(screen.queryByText('Hyper Driver')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Hypercar/ }));
    expect(screen.getByText('Hyper Driver')).toBeTruthy();
  });

  it('keeps the first class while the championship is running', () => {
    reset({ status: 'active' });
    renderPage();
    expect(screen.getByText('Hyper Driver')).toBeTruthy();
    expect(screen.queryByText('Gt Second')).toBeNull();
  });
});

describe('ChampionshipDetail details', () => {
  it('shortens duplicated class names', () => {
    reset();
    const { container } = renderPage();
    expect(container.textContent).toContain('Campione LMGT3');
    expect(container.textContent).not.toContain('LMGT3 - LMGT3');
  });

  it('keeps the staff adjustment list in step with new data', () => {
    const adj = (id, reason) => ({ id, driver_key: 'Gt Driver', car_class: 'LMGT3 - LMGT3', delta: -1, reason });
    reset({ isStaff: true, adjustments: [adj('a1', 'First penalty')] });
    const { rerender } = renderPage();
    expect(screen.getByText('First penalty')).toBeTruthy();
    state.adjustments = [adj('a1', 'First penalty'), adj('a2', 'Added elsewhere')];
    rerender(page());
    expect(screen.getByText('Added elsewhere')).toBeTruthy();
  });

  it('shows setup instructions to staff only when there are no rounds', () => {
    reset({ noRounds: true });
    const visitor = renderPage();
    expect(visitor.container.textContent).not.toContain('Championship ID');
    visitor.unmount();
    reset({ noRounds: true, isStaff: true });
    const staff = renderPage();
    expect(staff.container.textContent).toContain('Championship ID');
    expect(staff.container.textContent).not.toContain('sheet');
  });
});

describe('classLabel', () => {
  it('shortens only redundant names', () => {
    expect(classLabel('Hypercar - Hypercar')).toBe('Hypercar');
    expect(classLabel('LMP2 ELMS - LMP2')).toBe('LMP2');
    expect(classLabel('Porsche Cup - PRO-AM')).toBe('Porsche Cup - PRO-AM');
    expect(classLabel('PRO/AM - LMGT3')).toBe('PRO/AM - LMGT3');
    expect(classLabel('LMGT3 GOLD')).toBe('LMGT3 GOLD');
  });
});
