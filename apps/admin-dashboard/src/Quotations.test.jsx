import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

// patch-admin-quotations: Orders > Quotations: figures, filters, search, and one quotation in a side panel.
vi.mock('./auth', () => { class SessionExpiredError extends Error {} return { SessionExpiredError, getStoredToken: () => 't', API_BASE_URL: 'http://api.test' }; });
vi.mock('./components/ui', () => ({ Card: ({ children }) => <div>{children}</div> }));
import { QuotationsSection } from './Quotations';

const LIST = { quotations: [
  { id: 'QT-1', state: 'open', partyType: 'insurance', partyName: 'Tawuniya', totalUsd: 366.13, orderId: null, currency: { code: 'SAR', rate: 3.75 }, openCount: 3, createdAt: '2026-12-15T10:00:00Z', expiresAt: '2026-12-29T10:00:00Z', buyer: { name: 'Saad Al-Din', email: 's@x' }, link: 'https://beta/q/ABCD2345', shares: [{ payer: 'party', percent: 75, confirmed: false }, { payer: 'buyer', percent: 25, confirmed: true }] },
  { id: 'QT-2', state: 'ordered', partyType: 'employer', partyName: 'Al-Rajhi Fleet', totalUsd: 100, orderId: 'LP-9', currency: { code: 'SAR', rate: 3.75 }, openCount: 1, createdAt: '2026-12-14T10:00:00Z', expiresAt: '2026-12-28T10:00:00Z', buyer: { name: 'Noura', email: 'n@x' }, link: 'https://beta/q/BCDE2345', shares: [{ payer: 'party', percent: 100, confirmed: true }] },
  { id: 'QT-3', state: 'expired', partyType: 'insurance', partyName: 'Walaa', totalUsd: 80, orderId: null, currency: { code: 'USD', rate: 1 }, openCount: 0, createdAt: '2026-11-01T10:00:00Z', expiresAt: '2026-11-15T10:00:00Z', buyer: { name: 'Omar', email: 'o@x' }, link: 'https://beta/q/CDEF2345', shares: [{ payer: 'party', percent: 100, confirmed: false }] },
], month: { count: 2, open: 1, ordered: 1, conversionPercent: 50, orderedValueUsd: 100, topParties: [{ name: 'Tawuniya', count: 1 }, { name: 'Al-Rajhi Fleet', count: 1 }] } };
const ONE = { id: 'QT-1', state: 'open', createdAt: '2026-12-15T10:00:00Z', expiresAt: '2026-12-29T10:00:00Z', openCount: 3, vehicle: { brand: 'Dongfeng', model: 'Shine', year: 2024 },
  party: { type: 'insurance', name: 'Tawuniya', policyNumber: 'POL-1', reportNumber: 'NJM-5' }, items: [{ name: 'Steering column', quantity: 1, totalUsd: 336.13, oemNumber: 'X1' }], shippingUsd: 30, totalUsd: 366.13,
  currency: { code: 'SAR', rate: 3.75 }, shares: [{ id: 1, payer: 'party', percent: 75, amountUsd: 274.6, confirmed: false }, { id: 2, payer: 'buyer', percent: 25, amountUsd: 91.53, confirmed: true, payerName: 'Saad', paymentMethod: 'cod' }],
  orderId: null, link: 'https://beta/q/ABCD2345', buyer: { name: 'Saad Al-Din', email: 's@x' } };
beforeEach(() => {
  globalThis.fetch = vi.fn(async (url) => {
    const path = url.replace('http://api.test/quotations', '');
    const body = path === '/admin' ? LIST : path === '/admin/QT-1' ? ONE : path === '/admin/QT-2' ? { ...ONE, id: 'QT-2', state: 'ordered', orderId: 'LP-9' } : null;
    return { ok: Boolean(body), status: body ? 200 : 404, json: async () => body || { error: 'Quotation not found.' } };
  });
});

describe('Orders > Quotations', () => {
  it('shows the month figures and every quotation with who pays', async () => {
    render(<QuotationsSection onOpenOrder={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('50%')).toBeInTheDocument();
    expect(screen.getByText('Quotations this month')).toBeInTheDocument();
    expect(screen.getByText('Value ordered').parentElement).toHaveTextContent('$100.00');
    expect(screen.getByTestId('quote-row-QT-1')).toHaveTextContent('Tawuniya 75% · Buyer 25%');
    expect(screen.getByTestId('quote-row-QT-1')).toHaveTextContent('SAR 1,373');
    expect(screen.getByTestId('quote-row-QT-2')).toHaveTextContent('LP-9');
    expect(screen.getByTestId('quote-row-QT-2')).toHaveTextContent('Employer / company');
  });
  it('filters by state and searches', async () => {
    render(<QuotationsSection onOpenOrder={vi.fn()} onSessionExpired={vi.fn()} />);
    await screen.findByTestId('quote-row-QT-1');
    fireEvent.click(screen.getByTestId('quotes-filter-expired'));
    expect(screen.queryByTestId('quote-row-QT-1')).toBeNull(); expect(screen.getByTestId('quote-row-QT-3')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('quotes-filter-all'));
    fireEvent.change(screen.getByLabelText('Search quotations'), { target: { value: 'noura' } });
    expect(screen.getByTestId('quote-row-QT-2')).toBeInTheDocument(); expect(screen.queryByTestId('quote-row-QT-1')).toBeNull();
    fireEvent.change(screen.getByLabelText('Search quotations'), { target: { value: 'nothing-like-this' } });
    expect(screen.getByText('No quotation matches.')).toBeInTheDocument();
  });
  it('opens one: parts, shares with who confirmed, the link; Escape closes', async () => {
    render(<QuotationsSection onOpenOrder={vi.fn()} onSessionExpired={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('quote-row-QT-1'));
    const panel = await screen.findByTestId('quotation-panel');
    await within(panel).findByText('Steering column × 1', { exact: false });
    expect(panel).toHaveTextContent('POL-1'); expect(panel).toHaveTextContent('Waiting for confirmation'); expect(panel).toHaveTextContent('✓ Confirmed · Saad · cod');
    expect(within(panel).getByText('Open the quotation (PDF)').getAttribute('href')).toBe('https://beta/q/ABCD2345');
    expect(within(panel).queryByTestId('quotation-open-order')).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('quotation-panel')).toBeNull());
  });
  it('an ordered one opens its order', async () => {
    const onOpenOrder = vi.fn();
    render(<QuotationsSection onOpenOrder={onOpenOrder} onSessionExpired={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('quote-row-QT-2'));
    fireEvent.click(await screen.findByTestId('quotation-open-order'));
    expect(onOpenOrder).toHaveBeenCalledWith('LP-9');
  });
});
