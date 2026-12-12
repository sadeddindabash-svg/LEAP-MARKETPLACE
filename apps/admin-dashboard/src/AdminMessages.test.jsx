// patch-notification-links-all: the admin's own messages in the bell, and that clicking one opens what it is about.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LeapAdminApp from './App';
import { targetOf, timeAgo } from './AdminMessages';

const ADMIN_USER = { id: 'admin_dev_seed', email: 'admin@leap.dev', name: 'Dev Admin', role: 'admin', isOwner: true, allowedPages: 'all' };
const NOW = new Date().toISOString();
const MESSAGES = [
  { id: 'n1', type: 'supplier_message', title: 'Local order LP-77 came in', body: 'A buyer in Saudi Arabia ordered from a local seller.', linkType: 'order', linkId: 'LP-77', isRead: false, createdAt: NOW },
  { id: 'n2', type: 'return_status', title: 'Return 12 cancelled by the buyer', body: 'Order LP-5', linkType: 'return_case', linkId: '12', isRead: false, createdAt: NOW },
  { id: 'n3', type: 'supplier_message', title: 'Daily summary', body: 'Line one\nLine two\nLine three', linkType: null, linkId: null, isRead: true, createdAt: NOW },
];

function router(calls) {
  return vi.fn((url, opts = {}) => {
    const u = String(url);
    calls.push(`${opts.method || 'GET'} ${u}`);
    if (u.includes('/auth/login')) return Promise.resolve({ ok: true, json: async () => ({ token: 'fake.jwt.token', user: ADMIN_USER }) });
    if (u.includes('/auth/me')) return Promise.resolve({ ok: true, json: async () => ADMIN_USER });
    if (u.endsWith('/overview')) return Promise.resolve({ ok: true, json: async () => ({ totalOrders: 0, activeSuppliers: 0, pendingSuppliers: 1, openDisputes: 0, pendingModeration: 0, openTickets: 0, ordersByDay: [], unitsByCategory: [], topSuppliers: [] }) });
    if (u.endsWith('/notifications/me/unread-count')) return Promise.resolve({ ok: true, json: async () => ({ count: 2 }) });
    if (u.endsWith('/notifications/me')) return Promise.resolve({ ok: true, json: async () => MESSAGES });
    if (u.includes('/hub') || u.endsWith('/supplier')) return Promise.resolve({ ok: true, json: async () => [] });
    return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
  });
}

async function loginAsAdmin() {
  fireEvent.click(await screen.findByRole('button', { name: /log in/i }));
  await waitFor(() => screen.getByLabelText(/email/i));
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'admin@leap.dev' } });
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'admin_dev_password_123' } });
  fireEvent.click(screen.getByRole('button', { name: /log in/i }));
  await waitFor(() => expect(screen.getByRole('button', { name: /log out/i })).toBeInTheDocument());
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('Admin bell: Messages', () => {
  it('adds unread messages to the number, lists them, and an order message opens that order and is marked read', async () => {
    const calls = [];
    globalThis.fetch = router(calls);
    render(<LeapAdminApp />);
    await loginAsAdmin();
    // 1 supplier waiting + 2 unread messages
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications' })).toHaveTextContent('3'));
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await waitFor(() => expect(screen.getByText('Local order LP-77 came in')).toBeInTheDocument());
    expect(screen.getByText('Waiting for you')).toBeInTheDocument();
    expect(screen.getByText(/Messages · 2 new/)).toBeInTheDocument();
    expect(screen.getByText('Order LP-77 →')).toBeInTheDocument();
    expect(screen.getByText('Return 12 →')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Local order LP-77 came in'));
    await waitFor(() => expect(calls).toContain('PATCH http://localhost:4000/notifications/me/n1/read'));
    await waitFor(() => expect(calls.some((c) => c.startsWith('GET') && c.includes('/order/LP-77'))).toBe(true));
    expect(screen.queryByText('Local order LP-77 came in')).not.toBeInTheDocument();      // the list closed
  });

  it('a return message opens the return; Mark all read clears the count', async () => {
    const calls = [];
    globalThis.fetch = router(calls);
    render(<LeapAdminApp />);
    await loginAsAdmin();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications' })).toHaveTextContent('3'));
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await waitFor(() => screen.getByText('Mark all read'));
    fireEvent.click(screen.getByText('Mark all read'));
    await waitFor(() => expect(calls).toContain('PATCH http://localhost:4000/notifications/me/read-all'));
    expect(screen.queryByText(/Messages · 2 new/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Return 12 cancelled by the buyer'));
    await waitFor(() => expect(calls.some((c) => c.startsWith('GET') && c.includes('/returns/12'))).toBe(true));
  });

  it('works out where each kind of message leads', () => {
    expect(targetOf({ linkType: 'order', linkId: 'LP-1' })).toMatchObject({ kind: 'order', id: 'LP-1' });
    expect(targetOf({ linkType: 'supplier', linkId: 's1' })).toMatchObject({ kind: 'supplier', label: 'Supplier' });
    expect(targetOf({ linkType: 'page', linkId: 'refunds' })).toMatchObject({ kind: 'page', label: 'Refunds' });
    expect(targetOf({ linkType: 'page', linkId: 'x/../y' })).toBeNull();
    expect(targetOf({ linkType: null, linkId: null })).toBeNull();
    expect(targetOf({ linkType: 'order', linkId: null })).toBeNull();
    expect(timeAgo(new Date(Date.now() - 5 * 60000).toISOString())).toBe('5 min ago');
  });
});
