import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LangContext } from './langContext';
import { DeliveryResultCard, paymentText } from './DeliveryResult';

// patch-supplier-sees-delivery: a direct order's delivered / couldn't-deliver box, in the supplier's language, without the proof details.
const show = (order, lang = 'en') => render(<LangContext.Provider value={{ lang, t: null, toggle: () => {} }}><DeliveryResultCard order={order} /></LangContext.Provider>);
const base = { directShip: true, trackingNumber: 'SMSA123' };
const delivered = { delivered: true, deliveredAt: '2026-12-15T09:18:00Z', receivedBy: 'family', attempt: null, payment: { state: 'not_due', dueAt: '2026-12-29T09:18:00Z', term: 'after_return_window', payoutId: null } };

describe('delivery box', () => {
  it('delivered: when, who, tracking, expected payment', () => {
    show({ ...base, delivery: delivered });
    expect(screen.getByTestId('delivery-delivered')).toBeInTheDocument();
    expect(screen.getByText('Delivered to the buyer')).toBeInTheDocument();
    expect(screen.getByText("The buyer's family")).toBeInTheDocument();
    expect(screen.getByText('SMSA123')).toBeInTheDocument();
    expect(screen.getByText(/Expected about .*29 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Leap keeps the delivery photos/)).toBeInTheDocument();
  });
  it("couldn't deliver: the reason", () => {
    show({ ...base, delivery: { delivered: false, attempt: { at: '2026-12-15T08:02:00Z', reason: 'wrong_address' }, payment: null } });
    expect(screen.getByTestId('delivery-attempt')).toBeInTheDocument();
    expect(screen.getByText('Wrong or incomplete address')).toBeInTheDocument();
  });
  it('Arabic and Chinese', () => {
    const { unmount } = show({ ...base, delivery: delivered }, 'ar'); expect(screen.getByText('تم التسليم إلى المشتري')).toBeInTheDocument(); unmount();
    show({ ...base, delivery: delivered }, 'zh'); expect(screen.getByText('已送达买家')).toBeInTheDocument();
  });
  it('nothing for hub orders or without delivery news', () => {
    const { container, unmount } = show({ ...base, directShip: false, delivery: delivered }); expect(container.innerHTML).toBe(''); unmount();
    const r = show({ ...base, delivery: null }); expect(r.container.innerHTML).toBe('');
  });
  it('payment texts', () => {
    const w = { paid: (n) => `paid ${n}`, owed: 'owed', hold: 'hold', due: (d) => `due ${d}`, later: { after_delivery: 'later' } };
    expect(paymentText({ state: 'paid', payoutId: 4 }, w, 'en')).toBe('paid 4');
    expect(paymentText({ state: 'owed' }, w, 'en')).toBe('owed');
    expect(paymentText({ state: 'on_hold' }, w, 'en')).toBe('hold');
    expect(paymentText({ state: 'not_due', dueAt: null, term: 'after_delivery' }, w, 'en')).toBe('later');
    expect(paymentText(null, w, 'en')).toBe(null);
  });
});
