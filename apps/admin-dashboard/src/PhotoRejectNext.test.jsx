import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// patch-photo-reject-next: a part whose photos Leap rejected: ask for photos again, give it to another supplier, or cancel it; and the hint on Reject.
vi.mock('./auth', () => { class SessionExpiredError extends Error {} return { SessionExpiredError, getStoredToken: () => 't', API_BASE_URL: 'http://api.test' }; });
vi.mock('./components/ui', () => ({ PlateChip: ({ children }) => <span>{children}</span>, EnlargeablePhoto: (p) => <img alt="" {...p} /> }));
import { DirectPartPanel, PhotoCheckSection } from './PhotoCheck';

const SLOTS = [['front', 'The part, front'], ['back', 'The part, back'], ['part_number', 'Part number / label close-up']].map(([key, name]) => ({ key, name }));
const PART = (over = {}) => ({ subOrderId: 7, orderId: 'LP-1', supplierName: 'Gulf Parts', supplierCountry: 'Saudi Arabia', status: 'rejected', adminNote: 'take again clear photos', photos: { front: '/uploads/a.jpg' }, slots: SLOTS, items: [{ productId: 'pA', name: 'Disc', quantity: 1 }], rounds: 1, shipmentStatus: null, ...over });
const ALTS = [{ productId: 'pA', name: 'Disc', quantity: 1, alternatives: [
  { productId: 'pB', name: 'Disc B', supplierId: 'sB', supplierName: 'Al-Noor', stockQuantity: 4, supplierPrice: 195, currencyCode: 'SAR', supplierPriceCny: 370 },
  { productId: 'pC', name: 'Disc C', supplierId: 'sC', supplierName: 'Shenzhen Brake', stockQuantity: 12, supplierPrice: 180, currencyCode: 'CNY', supplierPriceCny: 180 }] }];
let calls; let routes;
beforeEach(() => {
  calls = [];
  routes = { 'GET /direct-inspection/admin/7': () => PART(), 'GET /direct-inspection/admin/7/alternatives': () => ALTS,
    'POST /direct-inspection/admin/7/reopen': () => PART({ status: 'redo', redoSlots: ['back'] }), 'POST /direct-inspection/admin/7/move': () => ({ movedTo: { subOrderId: 9 } }), 'POST /direct-inspection/admin/7/cancel': () => ({ cancelled: true }) };
  globalThis.fetch = vi.fn(async (url, opt = {}) => {
    const key = `${opt.method || 'GET'} ${url.replace('http://api.test', '')}`;
    calls.push({ key, body: opt.body ? JSON.parse(opt.body) : undefined });
    const f = routes[key]; return { ok: Boolean(f), status: f ? 200 : 404, json: async () => (f ? f() : { error: 'nope' }) };
  });
});
const panel = async (sub = { subOrderId: 7, status: 'preparing' }, onChanged = vi.fn()) => { render(<DirectPartPanel subOrder={sub} onChanged={onChanged} onSessionExpired={vi.fn()} />); await screen.findByTestId('direct-part-panel'); return onChanged; };

describe('a rejected part', () => {
  it('shows the three ways on only while the part is open', async () => {
    await panel(); expect(screen.getByTestId('rejected-actions')).toBeInTheDocument();
    expect(screen.getByText('↺ Ask for photos again')).toBeInTheDocument(); expect(screen.getByText('⇄ Give to another supplier')).toBeInTheDocument(); expect(screen.getByText('Cancel this part')).toBeInTheDocument();
  });
  it('is not offered on a cancelled part or one that has a shipment', async () => {
    const { unmount } = render(<DirectPartPanel subOrder={{ subOrderId: 7, status: 'cancelled' }} onSessionExpired={vi.fn()} />); await screen.findByTestId('direct-part-panel'); expect(screen.queryByTestId('rejected-actions')).toBeNull(); unmount();
    routes['GET /direct-inspection/admin/7'] = () => PART({ shipmentStatus: 'inspected' }); await panel(); expect(screen.queryByTestId('rejected-actions')).toBeNull();
  });
  it('ask for photos again: needs a ticked photo, sends the slots and the note, then shows the new state', async () => {
    const onChanged = await panel(); fireEvent.click(screen.getByTestId('reject-reopen'));
    expect(screen.getByTestId('reopen-send')).toBeDisabled();
    fireEvent.click(screen.getByTestId('reopen-slot-back')); fireEvent.change(screen.getByPlaceholderText(/What is wrong with them/), { target: { value: 'Blurry' } });
    fireEvent.click(screen.getByTestId('reopen-send'));
    await waitFor(() => expect(calls.find((c) => c.key === 'POST /direct-inspection/admin/7/reopen').body).toEqual({ slots: ['back'], note: 'Blurry' }));
    await waitFor(() => expect(screen.queryByTestId('rejected-actions')).toBeNull()); expect(screen.getByText('New photos asked for')).toBeInTheDocument(); expect(onChanged).toHaveBeenCalled();
  });
  it('give to another supplier: cheapest first, restock off by default, sends the mapping', async () => {
    const onChanged = await panel(); fireEvent.click(screen.getByTestId('reject-move'));
    const opts = await screen.findAllByTestId(/move-option-/); expect(opts.map((o) => o.dataset.testid)).toEqual(['move-option-sC', 'move-option-sB']);
    expect(screen.getByTestId('move-send')).toBeDisabled(); expect(screen.getByTestId('reject-restock')).not.toBeChecked();
    fireEvent.click(screen.getByTestId('move-option-sB').querySelector('input')); fireEvent.click(screen.getByTestId('move-send'));
    await waitFor(() => expect(calls.find((c) => c.key === 'POST /direct-inspection/admin/7/move').body).toEqual({ items: [{ productId: 'pA', alternativeProductId: 'pB' }], restock: false }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });
  it('no other supplier: says so', async () => {
    routes['GET /direct-inspection/admin/7/alternatives'] = () => [{ productId: 'pA', quantity: 1, alternatives: [] }];
    await panel(); fireEvent.click(screen.getByTestId('reject-move')); expect(await screen.findByTestId('move-none')).toBeInTheDocument();
  });
  it('cancel: reason and the restock switch are sent; an error is shown', async () => {
    await panel(); fireEvent.click(screen.getByTestId('reject-cancel'));
    fireEvent.change(screen.getByPlaceholderText(/Reason for the buyer/), { target: { value: 'Wrong part' } }); fireEvent.click(screen.getByTestId('reject-restock'));
    routes['POST /direct-inspection/admin/7/cancel'] = undefined; fireEvent.click(screen.getByTestId('cancel-send'));
    expect(await screen.findByRole('alert')).toHaveTextContent('nope');
    routes['POST /direct-inspection/admin/7/cancel'] = () => ({ cancelled: true }); fireEvent.click(screen.getByTestId('cancel-send'));
    await waitFor(() => expect(calls.filter((c) => c.key === 'POST /direct-inspection/admin/7/cancel').pop().body).toEqual({ reason: 'Wrong part', restock: true }));
  });
});

describe('the Reject step', () => {
  it('a note about the photos suggests asking for new photos instead', async () => {
    routes['GET /direct-inspection/admin/queue'] = () => [PART({ status: 'submitted' })];
    render(<PhotoCheckSection onOpenOrder={vi.fn()} onSessionExpired={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('photo-reject-7'));
    const ta = screen.getByPlaceholderText(/Why can the part not be accepted/);
    fireEvent.change(ta, { target: { value: 'Wrong part number' } }); expect(screen.queryByTestId('photo-reject-hint')).toBeNull();
    fireEvent.change(ta, { target: { value: 'take again clear photos' } }); expect(screen.getByTestId('photo-reject-hint')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('photo-reject-hint-redo')); expect(screen.getByText('Which photos must the supplier take again?')).toBeInTheDocument();
  });
});
