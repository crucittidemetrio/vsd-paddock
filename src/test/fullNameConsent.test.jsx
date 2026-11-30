import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ConsentForm from '../pages/ConsentForm';
import DriverCard from '../components/shared/DriverCard';
import { publicName } from '../utils/driverName';

const state = vi.hoisted(() => ({ data: null, mutate: null }));

vi.mock('../hooks/useConsent', () => ({
  useConsentStatus: () => ({ data: state.data, isLoading: false }),
  useAcceptConsent: () => ({ mutate: state.mutate, isPending: false }),
  useConsentedDriverPhoto: () => null,
}));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ driver: { driver_id: 'VSD999', display_name: 'Mario R.' } }) }));

const record = (over = {}) => ({
  consent_id: 'c1', birth_date: '1980-05-01', site_consent: true, social_consent: false,
  full_name_consent: false, ...over,
});
const optIn = () => screen.getByRole('checkbox', { name: /Mostra il mio nome e cognome/ });
const save = () => fireEvent.click(screen.getByRole('button', { name: /Salva le mie scelte/ }));
const sent = () => state.mutate.mock.calls[0][0];

describe('full name opt-in', () => {
  beforeEach(() => {
    state.mutate = vi.fn();
    state.data = { has_current: true, full_name: 'Mario Rossi', record: record() };
  });

  it('is off by default, previews the name and sends true only when ticked', () => {
    render(<ConsentForm />);
    expect(optIn().checked).toBe(false);
    expect(screen.getByText('«Mario Rossi»')).toBeTruthy();
    fireEvent.click(optIn());
    save();
    expect(sent().full_name_consent).toBe(true);
  });

  it('drops the opt-in when the site consent is removed', () => {
    state.data.record = record({ full_name_consent: true });
    render(<ConsentForm />);
    expect(optIn().checked).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /dati sportivi/ }));
    expect(optIn().disabled).toBe(true);
    expect(optIn().checked).toBe(false);
    save();
    expect(sent().full_name_consent).toBe(false);
  });

  it('stays unavailable to minors', () => {
    state.data.record = record({ birth_date: `${new Date().getFullYear() - 15}-01-01` });
    render(<ConsentForm />);
    expect(optIn().disabled).toBe(true);
    expect(screen.getByText('Per i minorenni resta la forma abbreviata.')).toBeTruthy();
  });

  it('stays unavailable without a registered name', () => {
    state.data.full_name = '';
    render(<ConsentForm />);
    expect(optIn().disabled).toBe(true);
    expect(screen.getByText(/Non risulta un nome registrato/)).toBeTruthy();
  });
});

describe('publicName', () => {
  it('uses the full name only when the server sends it', () => {
    expect(publicName({ display_name: 'Mario R.', public_name: null, real_name: 'Mario Rossi' })).toBe('Mario R.');
    expect(publicName({ display_name: 'Mario R.', public_name: 'Mario Rossi' })).toBe('Mario Rossi');
    expect(publicName(undefined)).toBe('');
  });

  it('reaches the roster card', () => {
    render(<MemoryRouter><DriverCard driver={{ driver_id: 'VSD999', display_name: 'Mario R.', public_name: 'Mario Rossi' }} /></MemoryRouter>);
    expect(screen.getByText('Mario Rossi')).toBeTruthy();
  });
});
