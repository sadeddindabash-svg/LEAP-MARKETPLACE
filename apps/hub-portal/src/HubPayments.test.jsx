import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// patch-shippers: Settings > Payments in the hub portal.
vi.mock('./auth', () => { class SessionExpiredError extends Error {} return { SessionExpiredError, getStoredToken: () => 't', API_BASE_URL: 'http://api.test' }; });
vi.mock('./langContext', () => ({ useLang: () => ({ lang: 'en' }) }));
import HubPayments from './HubPayments';

describe('Hub payments', () => {
  it('shows what Leap owes and each statement', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ registered: true, currency: 'CNY', schedule: 'weekly', owed: 1185.5,
      statements: [{ id: 2, label: 'Sat 5 Dec – Fri 11 Dec 2026', total: 1185.5, currency: 'CNY', status: 'open', lines: [{}, {}, {}] }, { id: 1, label: 'Sat 28 Nov – Fri 4 Dec 2026', total: 3980, currency: 'CNY', status: 'paid', reference: '7731', lines: new Array(11).fill({}) }] }) }));
    render(<HubPayments />);
    expect((await screen.findAllByText('CNY 1,185.50')).length).toBe(2);
    expect(screen.getByText('Paid weekly (Friday)')).toBeInTheDocument();
    expect(screen.getByText('Paid · ref 7731')).toBeInTheDocument();
    expect(screen.getByText('To pay')).toBeInTheDocument();
  });
  it('nothing when the hub is not a registered shipper', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ registered: false, statements: [] }) }));
    const { container } = render(<HubPayments />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
  });
});
