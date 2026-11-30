import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SearchLauncher from '../components/search/SearchLauncher';
import { visibleSections, searchItems } from '../utils/siteSearch';

const auth = vi.hoisted(() => ({ current: {} }));

vi.mock('../hooks/useAuth', () => ({ useAuth: () => auth.current }));
vi.mock('../hooks/useRoster', () => ({
  useDrivers: () => ({ data: [{ driver_id: 'VSD999', display_name: 'Nicolò R.', public_name: null, race_number: 42 }] }),
}));
vi.mock('../hooks/useRaces', () => ({
  useRaces: () => ({ data: [{ race_id: 'R1', race_name: 'Round 1', date: '2026-09-27T19:00:00Z', track_id: 'imola' }] }),
}));
vi.mock('../hooks/useChampionships', () => ({ useChampionships: () => ({ data: [{ id: 'c1', name: 'Test Cup', season: '2026' }] }) }));
vi.mock('../hooks/useLookups', () => ({ useTracks: () => ({ data: [{ track_id: 'imola', track_name: 'Imola' }] }) }));

const visitor = { isAuthenticated: false, isVsdPilot: false, isStaff: false, isAdmin: false, canMessage: false, driver: null };
const paths = (a) => visibleSections({ ...visitor, ...a }).map(s => s.to);

function Where() {
  return <div data-testid="path">{useLocation().pathname}</div>;
}
const renderSearch = () => render(<MemoryRouter><SearchLauncher /><Where /></MemoryRouter>);
const input = () => screen.getByRole('combobox');
const type = (value) => fireEvent.change(input(), { target: { value } });

describe('search sections follow the sidebar permissions', () => {
  it('hides pilot and admin pages from visitors', () => {
    const list = paths();
    expect(list).toContain('/roster');
    expect(list).not.toContain('/records');
    expect(list).not.toContain('/consenso');
    expect(list.some(p => p.startsWith('/admin'))).toBe(false);
  });

  it('keeps admin-only pages away from plain staff', () => {
    const staff = paths({ isAuthenticated: true, isVsdPilot: true, isStaff: true });
    expect(staff).toContain('/admin/races');
    expect(staff).not.toContain('/admin/treasury');
    expect(paths({ isAuthenticated: true, isVsdPilot: true, isStaff: true, isAdmin: true })).toContain('/admin/treasury');
  });

  it('gives the message page to pilots allowed to send messages', () => {
    const list = paths({ isAuthenticated: true, isVsdPilot: true, canMessage: true });
    expect(list.filter(p => p.startsWith('/admin'))).toEqual(['/admin/messenger']);
  });
});

describe('searchItems', () => {
  const items = [
    { label: 'Calendario', keywords: 'date' },
    { label: 'Gestione Gare', keywords: '' },
    { label: 'Gare', keywords: '' },
    { label: 'Perché', keywords: '' },
  ];
  it('ranks label prefixes first and ignores accents and case', () => {
    expect(searchItems(items, 'gare').map(i => i.label)).toEqual(['Gare', 'Gestione Gare']);
    expect(searchItems(items, 'PERCHE')).toHaveLength(1);
    expect(searchItems(items, 'date')[0].label).toBe('Calendario');
    expect(searchItems(items, '  ')).toEqual([]);
  });
});

describe('search dialog', () => {
  beforeEach(() => { auth.current = visitor; });

  it('opens with Ctrl+K, lists the sections and closes with Escape', () => {
    renderSearch();
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('option', { name: /Calendario/ })).toBeTruthy();
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('finds a driver without accents and opens the profile with Enter', () => {
    renderSearch();
    fireEvent.click(screen.getByRole('button', { name: 'Cerca nel sito' }));
    type('nicolo');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(screen.getByTestId('path').textContent).toBe('/roster/VSD999');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('finds a race by circuit and reports empty searches', () => {
    renderSearch();
    fireEvent.click(screen.getByRole('button', { name: 'Cerca nel sito' }));
    type('imola');
    fireEvent.click(screen.getByRole('option', { name: /Round 1/ }));
    expect(screen.getByTestId('path').textContent).toBe('/race/R1');
    fireEvent.click(screen.getByRole('button', { name: 'Cerca nel sito' }));
    type('zzzz');
    expect(screen.getByText('Nessun risultato per «zzzz».')).toBeTruthy();
  });

  it('does not steal "/" while the user is typing in a field', () => {
    render(<MemoryRouter><SearchLauncher /><input aria-label="altro" /></MemoryRouter>);
    fireEvent.keyDown(screen.getByLabelText('altro'), { key: '/' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
