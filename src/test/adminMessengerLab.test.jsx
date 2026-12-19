import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Hooks mocked: the test checks which destinations each role sees and the
// payload sent for the VSD Lab forum and the Annunci channel, not the network.
const mocks = vi.hoisted(() => ({
  auth: { isStaff: true },
  mutateAsync: vi.fn(),
}));

vi.mock('../hooks/useAuth', () => ({ useAuth: () => mocks.auth }));
vi.mock('../hooks/useRoster', () => ({ useDrivers: () => ({ data: [], isLoading: false }) }));
vi.mock('../hooks/useDiscordMessenger', () => ({
  useMessengerSend: () => ({ mutateAsync: mocks.mutateAsync, isPending: false }),
}));

import AdminMessenger from '../pages/AdminMessenger';

const optionLabels = () => screen.getAllByRole('option').map(o => o.textContent);

describe('AdminMessenger — VSD Lab destinations', () => {
  beforeEach(() => {
    mocks.auth = { isStaff: true };
    mocks.mutateAsync.mockReset().mockResolvedValue({});
  });

  it('shows Annunci to staff and hides it from can_message-only users', () => {
    const { unmount } = render(<AdminMessenger />);
    expect(optionLabels()).toContain('📣 Annunci');
    unmount();

    mocks.auth = { isStaff: false, canMessage: true };
    render(<AdminMessenger />);
    expect(optionLabels()).not.toContain('📣 Annunci');
    expect(optionLabels()).toContain('🧪 VSD Lab (Forum)');
  });

  it('requires a title for the forum and sends it', async () => {
    const user = userEvent.setup();
    render(<AdminMessenger />);
    await user.selectOptions(screen.getByLabelText('Canale'), 'vsd_lab');
    await user.type(screen.getByLabelText('Testo del messaggio'), 'Ciao Lab');
    await user.click(screen.getByRole('button', { name: 'Crea post nel Forum' }));
    expect(screen.getByText('Il Forum richiede un titolo per il post.')).toBeInTheDocument();
    expect(mocks.mutateAsync).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Titolo del post'), 'Benvenuti');
    await user.click(screen.getByRole('button', { name: 'Crea post nel Forum' }));
    expect(mocks.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'channel', channel_key: 'vsd_lab', title: 'Benvenuti', text: 'Ciao Lab',
    }));
  });

  it('asks for a second click before pinging @everyone', async () => {
    const user = userEvent.setup();
    render(<AdminMessenger />);
    await user.selectOptions(screen.getByLabelText('Canale'), 'annunci');
    await user.type(screen.getByLabelText('Testo del messaggio'), 'Nasce VSD Lab');
    await user.click(screen.getByLabelText('Notifica tutti con @everyone'));

    await user.click(screen.getByRole('button', { name: 'Invia con @everyone' }));
    expect(mocks.mutateAsync).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Conferma: notifica a tutto il server' }));
    expect(mocks.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({
      channel_key: 'annunci', mention: 'everyone',
    }));
  });

  it('does not send title or mention to plain channels', async () => {
    const user = userEvent.setup();
    render(<AdminMessenger />);
    await user.type(screen.getByLabelText('Testo del messaggio'), 'Solo staff');
    await user.click(screen.getByRole('button', { name: 'Invia messaggio' }));
    const payload = mocks.mutateAsync.mock.calls[0][0];
    expect(payload.channel_key).toBe('staff');
    expect(payload).not.toHaveProperty('title');
    expect(payload).not.toHaveProperty('mention');
  });
});
