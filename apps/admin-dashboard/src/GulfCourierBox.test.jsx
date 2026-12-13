// patch-gulf-courier: the Gulf courier box on the admin's order page
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import GulfCourierBox from './GulfCourierBox';

const G = { subOrderId: 7, orderId: 'LP-2041', supplierName: 'Riyadh Brake Co.', toCountry: 'Kuwait', currency: 'SAR', couriers: ['Aramex', 'SMSA', 'DHL Express', 'Other'], photosApproved: true, shipmentStatus: 'inspected', shippingPaid: 57, booking: null };
afterEach(() => { vi.restoreAllMocks(); });

describe('Gulf courier box', () => {
  it('shows nothing for a part that does not go to a Gulf buyer', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ gulf: null }) }));
    const { container } = render(<GulfCourierBox subOrderId={3} onSessionExpired={() => {}} />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(container.innerHTML).toBe('');
  });
  it('waits for the photo check before it can be booked', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ gulf: { ...G, photosApproved: false, shipmentStatus: null } }) }));
    render(<GulfCourierBox subOrderId={7} onSessionExpired={() => {}} />);
    expect(await screen.findByTestId('gulf-courier-state')).toHaveTextContent('Waiting for the photo check');
    expect(screen.getByLabelText('Tracking number')).toBeDisabled();
    expect(screen.queryByTestId('gulf-courier-save')).toBeNull();
  });
  it('books the pickup: the difference with what the buyer paid, then saves and tells the supplier', async () => {
    const calls = [];
    globalThis.fetch = vi.fn(async (url, o = {}) => {
      calls.push([o.method || 'GET', String(url), o.body]);
      if (o.method === 'PUT') return { ok: true, status: 200, json: async () => ({ gulf: { ...G, booking: { courier: 'SMSA', trackingNumber: 'SM778899', pickupOn: '2026-12-15', costSar: 41, bookedAt: new Date().toISOString() } } }) };
      return { ok: true, status: 200, json: async () => ({ gulf: G }) };
    });
    const changed = vi.fn();
    render(<GulfCourierBox subOrderId={7} onChanged={changed} onSessionExpired={() => {}} />);
    expect(await screen.findByTestId('gulf-courier-state')).toHaveTextContent('Book the pickup');
    expect(screen.getByTestId('gulf-courier-save')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Courier'), { target: { value: 'SMSA' } });
    fireEvent.change(screen.getByLabelText('Tracking number'), { target: { value: 'SM778899' } });
    fireEvent.change(screen.getByLabelText('Pickup day'), { target: { value: '2026-12-15' } });
    fireEvent.change(screen.getByLabelText("Courier's cost"), { target: { value: '41' } });
    expect(screen.getByTestId('gulf-courier-diff')).toHaveTextContent('+ SAR 16.00');
    fireEvent.click(screen.getByTestId('gulf-courier-save'));
    await waitFor(() => expect(screen.getByTestId('gulf-courier-state')).toHaveTextContent('Booked · supplier told'));
    const put = calls.find((c) => c[0] === 'PUT');
    expect(put[1]).toMatch(/\/local-sales\/gulf\/parts\/7$/);
    expect(JSON.parse(put[2])).toEqual({ courier: 'SMSA', trackingNumber: 'SM778899', pickupOn: '2026-12-15', costSar: 41 });
    expect(changed).toHaveBeenCalled();
  });
});
