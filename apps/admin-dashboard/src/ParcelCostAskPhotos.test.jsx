import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// patch-parcel-cost-order: a dearer parcel comes straight to the admin: Approve, Ask for parcel photos (with a note), or Send back.
vi.mock('./auth', () => { class SessionExpiredError extends Error {} return { SessionExpiredError, getStoredToken: () => 't', API_BASE_URL: 'http://api.test' }; });
import ShippingCostsPanel from './ShippingCostsPanel';

const P = (over) => ({ id: 7, shipmentId: 's7', orderId: 'LP-201373', hubName: 'Shenzhen', carrier: 'Aramex', weightKg: 5.8, enteredAt: '2026-12-15T10:00:00Z', enteredDay: '2026-12-15', enteredBy: 'Li',
  amount: 520, currency: 'CNY', paidUsd: 71.76, plannedUsd: 52.4, plannedEstimated: false, differenceUsd: 19.36, result: 'over', state: 'waiting', receiptPhoto: null, parcelPhoto: null, parcelPhotos: [], adminNote: null, ...over });
let waiting, posts;
beforeEach(() => {
  posts = [];
  globalThis.fetch = vi.fn(async (url, opt = {}) => {
    if (opt.method === 'POST') { posts.push({ url, body: JSON.parse(opt.body) }); return { ok: true, status: 200, json: async () => ({}) }; }
    return { ok: true, status: 200, json: async () => ({ kind: 'month', start: '2026-12-01', label: 'December 2026', running: true, tolerancePercent: 2, parcels: [], waiting,
      totals: { parcels: 0, plannedUsd: 0, paidUsd: 0, shippingResultUsd: 0, equal: 0, saved: { parcels: 0, usd: 0 }, over: { parcels: 0, usd: 0 }, waiting: waiting.length } }) };
  });
});

describe('Shipping costs waiting', () => {
  it('asks the hub for parcel photos with a note', async () => {
    waiting = [P()];
    render(<ShippingCostsPanel onSessionExpired={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('ask-photos'));
    const note = screen.getByLabelText('What the hub should photograph');
    expect(note.value).toMatch(/L×W×H/);
    fireEvent.change(note, { target: { value: 'Box on the scale please' } });
    fireEvent.click(screen.getByText('Ask the hub'));
    await waitFor(() => expect(posts[0]).toEqual({ url: 'http://api.test/parcel-costs/7/ask-photos', body: { note: 'Box on the scale please' } }));
  });
  it('photos asked: waiting for the hub, no approve; photos received: all shown, approve', async () => {
    waiting = [P({ state: 'needs_photo', adminNote: 'Box on the scale' })];
    const { unmount } = render(<ShippingCostsPanel onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/Photos asked: "Box on the scale". Waiting for the hub./)).toBeInTheDocument();
    expect(screen.queryByText('Approve · ship')).toBeNull(); expect(screen.queryByTestId('ask-photos')).toBeNull();
    unmount();
    waiting = [P({ parcelPhotos: ['/uploads/a.jpg', '/uploads/b.jpg'], parcelPhoto: '/uploads/a.jpg' })];
    render(<ShippingCostsPanel onSessionExpired={vi.fn()} />);
    expect(await screen.findByAltText('Parcel 2')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Approve · ship'));
    await waitFor(() => expect(posts[0].url).toBe('http://api.test/parcel-costs/7/approve'));
  });
});
