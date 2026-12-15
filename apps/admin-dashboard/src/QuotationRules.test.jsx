import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// patch-quote-split-rules: Orders > Quotations > ⚙ Rules, and the history in a quotation's panel.
vi.mock('./auth', () => { class SessionExpiredError extends Error {} return { SessionExpiredError, getStoredToken: () => 't', API_BASE_URL: 'http://api.test' }; });
vi.mock('./components/ui', () => ({ Card: ({ children }) => <div>{children}</div> }));
import { QuotationsSection, QuotationRulesCard } from './Quotations';

const RULES = { tellBuyerEachShare: true, remindOn: true, remindAfterDays: 2, remindBeforeDays: 1, expiredTellBuyer: true, expiredTellPayer: true, expiredTellAdmin: true, expiredNoneTellBuyer: true, carryMode: 'same', carryPercent: 5, reportMode: 'daily', reportHour: 9, updatedAt: null };
let calls, putReply;
beforeEach(() => {
  calls = []; putReply = null;
  globalThis.fetch = vi.fn(async (url, opt = {}) => {
    const path = url.replace('http://api.test/quotations', ''); const method = opt.method || 'GET';
    calls.push({ path, method, body: opt.body ? JSON.parse(opt.body) : undefined });
    if (path === '/admin/rules' && method === 'GET') return { ok: true, status: 200, json: async () => RULES };
    if (path === '/admin/rules' && method === 'PUT') return putReply || { ok: true, status: 200, json: async () => ({ ...JSON.parse(opt.body), updatedAt: '2026-12-15T14:00:00Z' }) };
    if (path === '/admin') return { ok: true, status: 200, json: async () => ({ quotations: [{ id: 'QT-1', state: 'expired', partyType: 'insurance', partyName: 'Tawuniya', totalUsd: 100, currency: { code: 'USD', rate: 1 }, openCount: 1, createdAt: '2026-12-01T10:00:00Z', expiresAt: '2026-12-08T10:00:00Z', buyer: { name: 'Saad' }, shares: [{ payer: 'party', percent: 75, confirmed: true }, { payer: 'buyer', percent: 25, confirmed: false }] }], month: {} }) };
    if (path === '/admin/QT-1') return { ok: true, status: 200, json: async () => ({ id: 'QT-1', state: 'expired', createdAt: '2026-12-01T10:00:00Z', expiresAt: '2026-12-08T10:00:00Z', openCount: 1, party: { type: 'insurance', name: 'Tawuniya' }, items: [], totalUsd: 100, currency: { code: 'USD', rate: 1 },
      shares: [{ id: 1, payer: 'party', percent: 75, amountUsd: 75, confirmed: true, confirmedEarlier: true, payerName: 'Claims' }, { id: 2, payer: 'buyer', percent: 25, amountUsd: 25, confirmed: false }], buyer: { name: 'Saad' },
      history: [{ kind: 'reminder_first', detail: 'Reminder to the buyer: you not confirmed yet', failed: false, at: '2026-12-03T10:00:00Z' }, { kind: 'expired_notice', detail: 'The email to Claims could not be sent: smtp down', failed: true, at: '2026-12-08T10:00:00Z' }] }) };
    return { ok: false, status: 404, json: async () => ({ error: 'nope' }) };
  });
});

describe('Quotations > Rules', () => {
  it('the tab opens the flow with the five steps and the plain words', async () => {
    render(<QuotationsSection onOpenOrder={vi.fn()} onSessionExpired={vi.fn()} />);
    fireEvent.click(screen.getByTestId('quotes-tab-rules'));
    expect(await screen.findByText('How a split quotation works')).toBeInTheDocument();
    ['A payer confirms their share', 'Chase the share still waiting', 'When time is up', 'The buyer renews it', 'What you are told'].forEach((t) => expect(screen.getByText(t)).toBeInTheDocument());
    expect(screen.getByTestId('quotation-rules-plain')).toHaveTextContent('2 days after the first confirmation');
    expect(screen.getByTestId('quotation-rules-save')).toBeDisabled();
  });
  it('changing settings updates the plain words and saves exactly the settings', async () => {
    render(<QuotationRulesCard onSessionExpired={vi.fn()} />);
    await screen.findByText('How a split quotation works');
    fireEvent.change(screen.getByTestId('qr-remindAfterDays'), { target: { value: '3' } });
    fireEvent.click(screen.getByTestId('qr-expiredTellPayer'));
    fireEvent.click(screen.getByTestId('qr-carryMode-pct'));
    fireEvent.change(screen.getByTestId('qr-carryPercent'), { target: { value: '8' } });
    const plain = screen.getByTestId('quotation-rules-plain');
    expect(plain).toHaveTextContent('3 days after the first confirmation');
    expect(plain).toHaveTextContent('the buyer and Leap are told nothing is owed');
    expect(plain).toHaveTextContent('changed by 8% or less');
    fireEvent.click(screen.getByTestId('quotation-rules-save'));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')).toBeTruthy());
    const body = calls.find((c) => c.method === 'PUT').body;
    expect(body).toEqual({ ...Object.fromEntries(Object.entries(RULES).filter(([k]) => k !== 'updatedAt')), remindAfterDays: 3, expiredTellPayer: false, carryMode: 'pct', carryPercent: 8 });
    expect(await screen.findByText('Saved ✓')).toBeInTheDocument();
    expect(screen.getByTestId('quotation-rules-save')).toBeDisabled();
  });
  it('turning reminders off hides their numbers; a refused save shows why', async () => {
    putReply = { ok: false, status: 400, json: async () => ({ error: 'First reminder: a whole number from 1 to 6.' }) };
    render(<QuotationRulesCard onSessionExpired={vi.fn()} />);
    await screen.findByText('How a split quotation works');
    fireEvent.click(screen.getByTestId('qr-remindOn-false'));
    expect(screen.queryByTestId('qr-remindAfterDays')).toBeNull();
    expect(screen.getByTestId('quotation-rules-plain')).toHaveTextContent('No reminders');
    fireEvent.click(screen.getByTestId('quotation-rules-save'));
    expect(await screen.findByRole('alert')).toHaveTextContent('1 to 6');
  });
  it('the panel shows the history (failures in red) and a share kept from the renewed quotation', async () => {
    render(<QuotationsSection onOpenOrder={vi.fn()} onSessionExpired={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('quote-row-QT-1'));
    const rows = await screen.findAllByTestId('quotation-history');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveTextContent('⚠ The email to Claims could not be sent');
    expect(screen.getByText(/Confirmed earlier \(kept from the renewed quotation\)/)).toBeInTheDocument();
  });
});
