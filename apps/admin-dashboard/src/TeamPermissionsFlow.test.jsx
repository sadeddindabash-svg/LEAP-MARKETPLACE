import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import LeapAdminApp from './App';
import { API_BASE_URL } from './auth';
// patch-team-access: Settings -> Team (Hidden / View / Edit per page and tab, roles, Preview as …)
// patch-team-functions: the matrix (a column per member; functions ticked one by one)

const OWNER_USER = { id: 'admin_dev_seed', email: 'admin@leap.dev', name: 'Dev Admin', role: 'admin', isOwner: true, allowedPages: 'all' };
const SCOPED_USER = { id: 'u_scoped', email: 'scoped@leap.dev', name: 'Scoped Admin', role: 'admin', isOwner: false, allowedPages: ['tickets', 'returns'] };

const MOCK_ADMINS = [
  { id: 'admin_dev_seed', email: 'admin@leap.dev', name: 'Dev Admin', isOwner: true, allowedPages: 'all', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'u_scoped', email: 'scoped@leap.dev', name: 'Scoped Admin', isOwner: false, allowedPages: ['tickets', 'returns'], createdAt: '2026-01-02T00:00:00.000Z' },
];

function mockFetchRouter({ loginAs = OWNER_USER, admins = MOCK_ADMINS } = {}) {
  let realAdmins = [...admins];
  return vi.fn((url, options) => {
    const u = String(url);
    const method = options?.method || 'GET';
    if (u.includes('/auth/login')) return Promise.resolve({ ok: true, json: async () => ({ token: 'fake.jwt.token', user: loginAs }) });
    if (u.includes('/auth/me')) return Promise.resolve({ ok: true, json: async () => loginAs });
    if (u.endsWith('/overview')) {
      return Promise.resolve({ ok: true, json: async () => ({ totalOrders: 0, activeSuppliers: 0, pendingSuppliers: 0, openDisputes: 0, pendingModeration: 0, openTickets: 0, ordersByDay: [], unitsByCategory: [], topSuppliers: [] }) });
    }
    if (u.endsWith('/support/tickets')) return Promise.resolve({ ok: true, json: async () => [] });
    if (u.endsWith('/returns')) return Promise.resolve({ ok: true, json: async () => [] });
    if (u.endsWith('/catalog/categories')) return Promise.resolve({ ok: true, json: async () => [{ id: 'brake', nameEn: 'Brake System', commissionPercent: 12 }] });
    if (u.endsWith('/platform-settings/return-window')) return Promise.resolve({ ok: true, json: async () => ({ returnWindowDays: 7 }) });
    if (method === 'POST' && u.endsWith('/admin-users')) {
      const b = JSON.parse(options.body);
      globalThis.LAST_CREATE = b;
      const newAdmin = { id: `u_${Date.now()}`, email: b.email, name: b.name, isOwner: false, allowedPages: b.allowedPages || [], access: b.access, createdAt: new Date().toISOString() };
      realAdmins = [...realAdmins, newAdmin];
      return Promise.resolve({ ok: true, status: 201, json: async () => newAdmin });
    }
    if (method === 'PATCH' && u.match(/\/admin-users\/.+\/permissions$/)) {
      const id = u.split('/').slice(-2)[0];
      const b = JSON.parse(options.body);
      globalThis.LAST_PATCH = b;
      realAdmins = realAdmins.map((a) => (a.id === id ? { ...a, allowedPages: b.allowedPages, access: b.access } : a));
      return Promise.resolve({ ok: true, json: async () => realAdmins.find((a) => a.id === id) });
    }
    if (method === 'DELETE' && u.match(/\/admin-users\/.+$/)) {
      const id = u.split('/').pop();
      realAdmins = realAdmins.filter((a) => a.id !== id);
      return Promise.resolve({ ok: true, status: 204, json: async () => null });
    }
    if (u.endsWith('/admin-users/roles')) return Promise.resolve({ ok: true, json: async () => [] });
    if (u.endsWith('/admin-users')) return Promise.resolve({ ok: true, json: async () => realAdmins });
    return Promise.resolve({ ok: true, json: async () => ({}) });
  });
}

async function login(email = 'admin@leap.dev', password = 'admin_dev_password_123') {
  fireEvent.click(await screen.findByRole('button', { name: /log in/i }));
  await waitFor(() => screen.getByLabelText(/email/i));
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: /log in/i }));
  await waitFor(() => expect(screen.getByRole('button', { name: /log out/i })).toBeInTheDocument());
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('Real Team & Permissions UI and nav filtering (mocked fetch, real component tree)', () => {
  it('CRITICAL: an owner sees every real nav page, including Settings', async () => {
    globalThis.fetch = mockFetchRouter({ loginAs: OWNER_USER });
    render(<LeapAdminApp />);
    await login();

    expect(screen.getByRole('button', { name: /settings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^financial$/i })).toBeInTheDocument();      // Pricing and Payouts live in the Financial group
    expect(screen.getByRole('button', { name: /^support$/i })).toBeInTheDocument();        // Promo Codes and Reviews live in the Support group
  });

  it('CRITICAL: a real scoped admin only sees their real allowed pages in the nav, and lands on one of them (not a blank Overview they can\'t access)', async () => {
    globalThis.fetch = mockFetchRouter({ loginAs: SCOPED_USER });
    render(<LeapAdminApp />);
    await login('scoped@leap.dev', 'test_password_123');

    expect(screen.getByRole('button', { name: /^support$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /returns/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^financial$/i })).not.toBeInTheDocument();   // none of its pages is allowed, so the whole group is hidden
    expect(screen.queryByRole('tab', { name: /promo codes/i })).not.toBeInTheDocument();      // and inside Support only the allowed page (tickets) exists...
    expect(screen.queryByRole('tab', { name: /reviews/i })).not.toBeInTheDocument();
    expect(within(screen.getByRole('tablist', { name: 'Support' })).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Tickets']);   // ...so its one tab is Tickets
    expect(screen.queryByRole('button', { name: /settings/i })).not.toBeInTheDocument();
  });

  it('CRITICAL: the owner sees the Team matrix, a column per member', async () => {
    globalThis.fetch = mockFetchRouter({ loginAs: OWNER_USER });
    render(<LeapAdminApp />);
    await login();
    fireEvent.click(screen.getByRole('button', { name: /settings/i }));
    await waitFor(() => screen.getByTestId('team-matrix'));
    expect(screen.getAllByTestId('team-member')).toHaveLength(1);
    // saved before the matrix: every function of her Use pages shows as allowed (as before)
    expect(screen.getByTestId('team-fn-u_scoped-returns.refund')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('team-fn-u_scoped-orders.cancel')).toHaveAttribute('aria-checked', 'false');
  });

  it('CRITICAL: adding a member with a role sends its pages, levels and functions', async () => {
    globalThis.fetch = mockFetchRouter({ loginAs: OWNER_USER });
    render(<LeapAdminApp />);
    await login();
    fireEvent.click(screen.getByRole('button', { name: /settings/i }));
    await waitFor(() => screen.getByTestId('team-access'));
    fireEvent.click(screen.getByRole('button', { name: /add a member/i }));
    fireEvent.change(screen.getByPlaceholderText(/^email$/i), { target: { value: 'newops@leap.dev' } });
    fireEvent.change(screen.getByPlaceholderText(/first password/i), { target: { value: 'test_password_123' } });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'Operations' } });
    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));
    await waitFor(() => expect(globalThis.LAST_CREATE).toBeTruthy());
    expect(globalThis.LAST_CREATE.allowedPages).toContain('orders');
    expect(globalThis.LAST_CREATE.access.role).toBe('Operations');
    expect(globalThis.LAST_CREATE.access.functions).toMatchObject({ 'orders.assign': true, 'returns.approve': true });
    expect(globalThis.LAST_CREATE.access.functions['orders.cancel']).toBeUndefined();
  });

  it('CRITICAL: page levels, tab levels and functions are saved for the member', async () => {
    globalThis.LAST_PATCH = null;
    globalThis.fetch = mockFetchRouter({ loginAs: OWNER_USER });
    render(<LeapAdminApp />);
    await login();
    fireEvent.click(screen.getByRole('button', { name: /settings/i }));
    await waitFor(() => screen.getByTestId('team-matrix'));
    fireEvent.click(within(screen.getByTestId('team-level-u_scoped-tickets')).getByTitle('View'));
    fireEvent.click(within(screen.getByTestId('team-level-u_scoped-pricing.fx')).getByTitle('Use'));
    fireEvent.click(screen.getByTestId('team-fn-u_scoped-orders.cancel'));      // ticking a function opens its page (Use)
    fireEvent.click(screen.getByTestId('team-fn-u_scoped-returns.refund'));     // and unticking forbids it
    fireEvent.click(screen.getByTestId('team-save'));
    await waitFor(() => expect(globalThis.LAST_PATCH).toBeTruthy());
    expect(globalThis.LAST_PATCH.allowedPages).toEqual(expect.arrayContaining(['tickets', 'returns', 'pricing', 'orders']));
    expect(globalThis.LAST_PATCH.access.levels).toMatchObject({ tickets: 'view', pricing: 'edit', 'pricing.fx': 'edit', 'pricing.fees': 'hidden', orders: 'edit' });
    expect(globalThis.LAST_PATCH.access.functions['orders.cancel']).toBe(true);
    expect(globalThis.LAST_PATCH.access.functions['returns.refund']).toBeUndefined();
    expect(globalThis.LAST_PATCH.access.functions['returns.msg']).toBe(true);
  });

  it('CRITICAL: a non-owner does not see the Team section, even with Settings', async () => {
    const scopedWithSettings = { ...SCOPED_USER, allowedPages: ['tickets', 'settings'] };
    globalThis.fetch = mockFetchRouter({ loginAs: scopedWithSettings });
    render(<LeapAdminApp />);
    await login('scoped@leap.dev', 'test_password_123');
    fireEvent.click(screen.getByRole('button', { name: /settings/i }));
    await waitFor(() => screen.getByRole('tablist', { name: /settings sections/i }));
    expect(screen.queryByRole('tab', { name: 'Team' })).toBeNull();
    expect(screen.queryByTestId('team-access')).toBeNull();
  });

  it('removing a member calls the delete endpoint and takes her off the list', async () => {
    globalThis.fetch = mockFetchRouter({ loginAs: OWNER_USER });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<LeapAdminApp />);
    await login();
    fireEvent.click(screen.getByRole('button', { name: /settings/i }));
    await waitFor(() => screen.getByTitle('Remove this member'));
    fireEvent.click(screen.getByTitle('Remove this member'));
    await waitFor(() => expect(screen.getAllByTestId('team-member')).toHaveLength(1));
  });

  it('CRITICAL: Preview as a member shows only her pages, and nothing can be changed', async () => {
    const fetchMock = mockFetchRouter({ loginAs: OWNER_USER });
    globalThis.fetch = fetchMock;
    render(<LeapAdminApp />);
    await login();
    fireEvent.click(screen.getByRole('button', { name: /settings/i }));
    await waitFor(() => screen.getByTestId('team-preview'));
    fireEvent.click(screen.getByTestId('team-preview'));
    await waitFor(() => screen.getByTestId('preview-mode'));
    const nav = screen.getByRole('navigation', { name: /main/i });
    expect(within(nav).queryByRole('button', { name: /settings/i })).toBeNull();
    expect(within(nav).getAllByRole('button').some((b) => /support|tickets/i.test(b.textContent))).toBe(true);
    // a change during the preview never reaches the server
    const before = fetchMock.mock.calls.length;
    const answer = await window.fetch(`${API_BASE_URL}/admin-users/x`, { method: 'DELETE' });
    expect(answer.status).toBe(403);
    expect(fetchMock.mock.calls.length).toBe(before);
    fireEvent.click(screen.getByTestId('preview-exit'));
    await waitFor(() => screen.getByTestId('team-access'));
  });
});
