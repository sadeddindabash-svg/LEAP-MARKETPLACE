import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// patch-parcel-cost-change: the hub changes the amount until the parcel is shipped.
vi.mock('./auth', () => { class SessionExpiredError extends Error {} return { SessionExpiredError, API_BASE_URL: 'http://api.test', uploadEvidencePhoto: vi.fn() }; });
vi.mock('./langContext', () => ({ useLang: () => ({ lang: 'en' }) }));
vi.mock('./UploadDonut', () => ({ default: () => null }));
import ShippingCostCard from './ShippingCostCard';

let status, posts, reply;
beforeEach(() => {
  posts = []; reply = null;
  globalThis.fetch = vi.fn(async (url, opt = {}) => {
    if (opt.method === 'POST') { posts.push(JSON.parse(opt.body)); if (reply) return reply; status = { state: 'waiting', mayShip: false, canChange: true }; }
    return { ok: true, status: 200, json: async () => status };
  });
});

describe('Change the amount', () => {
  it('waiting for Leap: change with a reason, sent as a change', async () => {
    status = { state: 'waiting', mayShip: false, canChange: true, currencies: ['CNY', 'SAR'], lastCurrency: 'CNY' };
    render(<ShippingCostCard shipmentId="s1" token="t" onChange={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('cost-change'));
    expect(screen.getByText(/It goes to Leap again with the new amount/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New amount'), { target: { value: '480' } });
    fireEvent.change(screen.getByLabelText('Why (optional)'), { target: { value: 'discount' } });
    fireEvent.click(screen.getByText('Send the new amount'));
    await waitFor(() => expect(posts[0]).toEqual({ change: true, amount: 480, currency: 'CNY', why: 'discount' }));
    await waitFor(() => expect(screen.queryByTestId('cost-change-form')).toBeNull());
  });
  it('cleared: the hint says an over-budget amount goes to Leap; a refusal is shown', async () => {
    status = { state: 'cleared', mayShip: true, canChange: true, currencies: ['SAR'], lastCurrency: 'SAR' };
    reply = { ok: false, status: 400, json: async () => ({ error: 'That is the same amount.' }) };
    render(<ShippingCostCard shipmentId="s1" token="t" onChange={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('cost-change'));
    expect(screen.getByText(/you cannot ship until Leap approves/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New amount'), { target: { value: '37.5' } });
    fireEvent.click(screen.getByText('Send the new amount'));
    expect(await screen.findByRole('alert')).toHaveTextContent('That is the same amount.');
  });
  it('no change button before the cost is sent or after a send-back form', async () => {
    status = { state: 'missing', mayShip: false, currencies: ['SAR'] };
    render(<ShippingCostCard shipmentId="s1" token="t" onChange={vi.fn()} />);
    await screen.findByText('Send the cost');
    expect(screen.queryByTestId('cost-change')).toBeNull();
  });
});
