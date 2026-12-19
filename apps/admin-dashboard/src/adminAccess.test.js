// patch-team-functions: who may use which function (patch-team-functions-2: + products, moderation, categories, vehicle data), and the portal stops a forbidden one before it reaches the server
import { describe, it, expect, vi } from 'vitest';
import { canDo, pageLevel, setAccessGuard } from './adminAccess';

const omar = { id: 'u1', isOwner: false, allowedPages: ['orders', 'returns'], access: { role: 'Support', levels: { orders: 'edit', returns: 'view' }, functions: { 'orders.address': true, 'returns.msg': true } } };

describe('team functions', () => {
  it('a function needs its page at Use and its own tick', () => {
    expect(pageLevel(omar, 'orders')).toBe('edit');
    expect(canDo(omar, 'orders', 'address')).toBe(true);
    expect(canDo(omar, 'orders', 'cancel')).toBe(false);
    expect(canDo(omar, 'returns', 'msg')).toBe(false);      // Returns is only View
    expect(canDo(omar, 'payouts', 'pay')).toBe(false);
  });
  it('the owner may do everything; a member saved before the matrix keeps every function of her Use pages', () => {
    expect(canDo({ isOwner: true, allowedPages: 'all' }, 'orders', 'cancel')).toBe(true);
    const legacy = { ...omar, access: { role: 'custom', levels: { orders: 'edit' }, functions: null } };
    expect(canDo(legacy, 'orders', 'cancel')).toBe(true);
  });
  it('a forbidden function is stopped in the portal with a clear message; an allowed one goes through', async () => {
    const real = vi.fn(async () => new Response('{}', { status: 200 }));
    window.fetch = real;
    setAccessGuard({ apiBase: 'https://api.test', user: omar, preview: false, viewOnly: false });
    const seen = [];
    window.addEventListener('leap:access-refused', (e) => seen.push(e.detail));
    const no = await window.fetch('https://api.test/order/LP-1/admin-cancel', { method: 'POST' });
    expect(no.status).toBe(403);
    expect(seen).toEqual(['You are not allowed to do this.']);
    const yes = await window.fetch('https://api.test/order/LP-1/address-english', { method: 'PUT' });
    expect(yes.status).toBe(200);
    expect(real).toHaveBeenCalledTimes(1);
    await window.fetch('https://api.test/order/LP-1', { method: 'GET' });
    expect(real).toHaveBeenCalledTimes(2);
  });
  it('a photo-only member may save photos, not names or stock; a forbidden delete is stopped (group 2)', async () => {
    const sara = { id: 'u2', isOwner: false, allowedPages: ['allProducts'], access: { role: 'Photo editor', levels: { allProducts: 'edit' }, functions: { 'allProducts.photos': true } } };
    const real = vi.fn(async () => new Response('{}', { status: 200 }));
    window.fetch = real;
    setAccessGuard({ apiBase: 'https://api.test', user: sara, preview: false, viewOnly: false });
    const ok = await window.fetch('https://api.test/catalog/admin/products/9', { method: 'PATCH', body: JSON.stringify({ images: ['/uploads/a.jpg'], videoMuted: true }) });
    expect(ok.status).toBe(200);
    const name = await window.fetch('https://api.test/catalog/admin/products/9', { method: 'PATCH', body: JSON.stringify({ images: [], nameEn: 'New name' }) });
    expect(name.status).toBe(403);
    const stock = await window.fetch('https://api.test/catalog/admin/products/9', { method: 'PATCH', body: JSON.stringify({ stockQuantity: 3 }) });
    expect(stock.status).toBe(403);
    const del = await window.fetch('https://api.test/catalog/admin/products/delete', { method: 'POST', body: '{}' });
    expect(del.status).toBe(403);
    const cat = await window.fetch('https://api.test/catalog/categories/7', { method: 'DELETE' });
    expect(cat.status).toBe(403);
    const car = await window.fetch('https://api.test/fitment/brands/3/photo', { method: 'PATCH' });
    expect(car.status).toBe(403);
    expect(real).toHaveBeenCalledTimes(1);
  });
});
