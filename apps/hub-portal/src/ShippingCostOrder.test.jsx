import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// patch-parcel-cost-order: over budget goes straight to Leap; Leap may ask for parcel photos (with a note); "Shipped to buyer" waits for the cost.
vi.mock('./auth', () => { class SessionExpiredError extends Error {} return { SessionExpiredError, API_BASE_URL: 'http://api.test', uploadEvidencePhoto: vi.fn(async () => ({ url: `/uploads/p${Math.random().toString(36).slice(2, 7)}.jpg` })) }; });
vi.mock('./langContext', () => ({ useLang: () => ({ lang: 'en' }) }));
vi.mock('./UploadDonut', () => ({ default: () => <span>…</span> }));
import ShippingCostCard from './ShippingCostCard';

let status, posts;
beforeEach(() => {
  posts = [];
  globalThis.fetch = vi.fn(async (url, opt = {}) => {
    if (opt.method === 'POST') { const b = JSON.parse(opt.body); posts.push(b); if (b.amount) status = { state: 'waiting', mayShip: false }; if (b.parcelPhotos) status = { state: 'waiting', mayShip: false }; }
    return { ok: true, status: 200, json: async () => status };
  });
});

describe('Shipping cost card', () => {
  it('over budget: "Sent to Leap to check", no photo asked, and the ship step waits', async () => {
    status = { state: 'missing', mayShip: false, currencies: ['CNY', 'USD'], lastCurrency: 'CNY' };
    const onChange = vi.fn();
    render(<ShippingCostCard shipmentId="s1" token="t" onChange={onChange} />);
    fireEvent.change(await screen.findByLabelText('What you paid the carrier'), { target: { value: '520' } });
    fireEvent.change(screen.getByLabelText('Carrier'), { target: { value: 'Aramex' } });
    fireEvent.click(screen.getByText('Send the cost'));
    expect(await screen.findByText(/Sent to Leap to check/)).toBeInTheDocument();
    expect(posts[0]).toEqual({ amount: 520, currency: 'CNY', carrier: 'Aramex' });
    expect(screen.queryByText(/Parcel photos/i)).toBeNull();
    expect(screen.getByTestId('shipping-cost-ship-later')).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
  it('Leap asks for photos: the note, 1 to 4 photos, then sent together', async () => {
    status = { state: 'needs_photo', mayShip: false, needsParcelPhoto: true, adminNote: 'Box on the scale, L×W×H and kg written on it' };
    render(<ShippingCostCard shipmentId="s1" token="t" onChange={vi.fn()} />);
    expect(await screen.findByTestId('shipping-cost-note')).toHaveTextContent('Box on the scale');
    fireEvent.click(screen.getByText('Send the photos'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Take the parcel photo first.');
    const pick = () => { const inputs = document.querySelectorAll('input[type=file]'); fireEvent.change(inputs[inputs.length - 1], { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } }); };
    pick(); await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(1));
    pick(); await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(2));
    fireEvent.click(screen.getByText('Send the photos'));
    await waitFor(() => expect(posts.at(-1).parcelPhotos).toHaveLength(2));
    expect(await screen.findByText(/Sent to Leap to check/)).toBeInTheDocument();
  });
  it('cleared: may ship, no "opens once cleared" line', async () => {
    status = { state: 'cleared', mayShip: true };
    const onChange = vi.fn();
    render(<ShippingCostCard shipmentId="s1" token="t" onChange={onChange} />);
    expect(await screen.findByText('Cost recorded. You can ship this parcel.')).toBeInTheDocument();
    expect(screen.queryByTestId('shipping-cost-ship-later')).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(true);
  });
});
