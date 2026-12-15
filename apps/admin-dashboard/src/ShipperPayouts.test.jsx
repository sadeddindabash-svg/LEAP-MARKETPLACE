import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// patch-shippers: Payouts > 🚚 Shippers: the list by country, registering, and paying a statement.
vi.mock('./auth', () => { class SessionExpiredError extends Error {} return { SessionExpiredError, getStoredToken: () => 't', API_BASE_URL: 'http://api.test', uploadImage: vi.fn(async () => ({ url: '/uploads/r.jpg' })) }; });
import ShipperPayouts from './ShipperPayouts';

const OPTIONS = { countries: [{ name: 'China', currency: 'CNY' }, { name: 'Saudi Arabia', currency: 'SAR' }, { name: 'Kuwait', currency: 'KWD' }], schedules: ['daily', 'weekly', 'monthly'],
  hubs: [{ id: 'h1', name: 'Shenzhen hub', taken: true }, { id: 'h2', name: 'Yiwu hub', taken: false }], driverCompanies: [{ name: 'Rayyan Express', drivers: 4 }] };
const SHIPPERS = [
  { id: 1, kind: 'hub', name: 'Shenzhen inspection hub', country: 'China', currency: 'CNY', schedule: 'weekly', hubId: 'h1', hubName: 'Shenzhen hub', bankName: 'ICBC', account: '···· 4471', weightBands: [], extraPerKg: 0, failedTryFee: 0, active: true, owed: 4386.5, payFrom: '2026-12-01' },
  { id: 2, kind: 'local', name: 'Rayyan', country: 'Saudi Arabia', currency: 'SAR', schedule: 'daily', driverCompany: 'Rayyan Express', drivers: 4, bankName: 'Al Rajhi', account: '···· 2209', weightBands: [[2, 18], [5, 25], [10, 35]], extraPerKg: 3, failedTryFee: 8, active: true, owed: 33, payFrom: '2026-12-01' },
];
const ST = (status, extra = {}) => ({ id: 9, shipperId: 2, shipperName: 'Rayyan', shipperKind: 'local', country: 'Saudi Arabia', label: 'Mon 14 Dec 2026', currency: 'SAR', total: 33, status, preparedBy: 'a@x', approvedBy: 'b@x',
  lines: [{ id: 1, kind: 'delivery', orderId: 'LP-1', at: '2026-12-14T10:00:00Z', detail: 'Delivered (buyer code)', weightKg: 3.2, amount: 25, removed: false }, { id: 2, kind: 'failed_try', orderId: 'LP-2', at: '2026-12-14T11:00:00Z', detail: 'Failed try (not home)', weightKg: null, amount: 8, removed: false }],
  shipper: { ...SHIPPERS[1], account: status === 'approved' ? 'SA44 8000 0000 6080 1012 2209' : '···· 2209' }, ...extra });
let calls, statement;
beforeEach(() => {
  calls = []; statement = ST('open');
  globalThis.fetch = vi.fn(async (url, opt = {}) => {
    const path = url.replace('http://api.test/shippers', ''); const method = opt.method || 'GET';
    calls.push({ path, method, body: opt.body ? JSON.parse(opt.body) : undefined });
    let body = null;
    if (path === '' && method === 'GET') body = SHIPPERS;
    else if (path === '/options') body = OPTIONS;
    else if (path === '/statements') body = [{ ...statement, lines: undefined, lineCount: 2 }];
    else if (path === '/statements/9' && method === 'GET') body = statement;
    else if (path === '/statements/9/prepare') { statement = ST('prepared'); body = statement; }
    else if (path === '/statements/9/approve') { statement = ST('approved'); body = statement; }
    else if (path === '/statements/9/paid') { statement = ST('paid', { reference: 'FT1', paidAt: '2026-12-15T10:00:00Z', emailedAt: '2026-12-15T10:00:00Z' }); body = statement; }
    else if (path === '/statements/9/lines/2/remove') { statement = ST('open', { total: 25, lines: [statement.lines[0], { ...statement.lines[1], removed: true, removeReason: 'no call' }] }); body = statement; }
    else if (path === '' && method === 'POST') body = { ...SHIPPERS[1], id: 3, name: JSON.parse(opt.body).name, country: 'Kuwait', currency: 'KWD' };
    return { ok: Boolean(body), status: body ? 200 : 404, json: async () => body || { error: 'nope' } };
  });
});
const openIt = async () => { render(<ShipperPayouts onSessionExpired={vi.fn()} />); fireEvent.click(screen.getByText(/Shippers ·|🚚 Shippers/)); await screen.findByTestId('shipper-1'); };

describe('Payouts > Shippers', () => {
  it('lists shippers and filters by country', async () => {
    await openIt();
    expect(screen.getByTestId('shipper-2')).toHaveTextContent('0–2 kg 18 · 2–5 kg 25 · 5–10 kg 35 · +3/kg · failed try 8 · 4 drivers');
    fireEvent.click(screen.getByTestId('country-China'));
    expect(screen.queryByTestId('shipper-2')).toBeNull(); expect(screen.getByTestId('shipper-1')).toHaveTextContent('Paid back what Shenzhen hub entered');
  });
  it('registers a local company in a country, with live price examples', async () => {
    await openIt();
    fireEvent.click(screen.getByTestId('shippers-tab-add'));
    fireEvent.change(screen.getByLabelText('Country'), { target: { value: 'Kuwait' } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kuwait Fast' } });
    fireEvent.change(screen.getByLabelText("Drivers' company"), { target: { value: 'Kuwait Fast' } });
    fireEvent.change(screen.getByLabelText('Bank'), { target: { value: 'NBK' } });
    fireEvent.change(screen.getByLabelText('Account'), { target: { value: 'KW81 1234' } });
    fireEvent.click(screen.getByTestId('sched-monthly'));
    expect(screen.getByTestId('band-examples')).toHaveTextContent('3.2 kg → KWD 25.00');
    fireEvent.click(screen.getByTestId('shipper-save'));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '')).toBeTruthy());
    const b = calls.find((c) => c.method === 'POST' && c.path === '').body;
    expect(b).toMatchObject({ kind: 'local', country: 'Kuwait', name: 'Kuwait Fast', driverCompany: 'Kuwait Fast', schedule: 'monthly', weightBands: [[2, 18], [5, 25], [10, 35]], extraPerKg: 3 });
  });
  it('a statement: remove a line with a reason, prepare, approve, see the full account, mark paid with a reference', async () => {
    await openIt();
    fireEvent.click(screen.getByTestId('shippers-tab-statements'));
    fireEvent.click(await screen.findByTestId('statement-9'));
    await screen.findByTestId('statement-view');
    fireEvent.click(screen.getByTestId('remove-2'));
    fireEvent.change(screen.getByLabelText('Why remove'), { target: { value: 'no call' } });
    fireEvent.click(screen.getByText('Remove'));
    await waitFor(() => expect(screen.getByTestId('statement-total')).toHaveTextContent('SAR 25.00'));
    expect(screen.getByText(/Removed: no call/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('prepare'));
    await screen.findByText(/Another admin must approve it/);
    fireEvent.click(screen.getByTestId('approve'));
    expect(await screen.findByText('SA44 8000 0000 6080 1012 2209')).toBeInTheDocument();
    expect(screen.getByTestId('paid')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Bank reference'), { target: { value: 'FT1' } });
    fireEvent.click(screen.getByTestId('paid'));
    expect(await screen.findByText(/✓ Paid .* reference FT1 · statement emailed/)).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/statements/9/paid').body).toEqual({ reference: 'FT1' });
  });
});
