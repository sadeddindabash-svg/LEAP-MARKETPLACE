#!/usr/bin/env node
/* patch-card-basket: card payment keeps the basket until it is paid (confirmed with the person via mockup).
 *   Needs patch-card-payment-test and patch-card-payment-screens first.
 *   "Place order and pay" no longer empties the basket: the ordered lines leave it only when Amazon confirms the payment (the server
 *   takes them out of the basket the order came from, and its promo code). Left Amazon's page or declined: "Pay now" / "Try again" and
 *   "Cancel and back to basket" (the server asks Amazon first: a payment that went through is never cancelled; if Amazon cannot be asked,
 *   nothing is cancelled). Time over: cancelled as before, the parts are still in the basket. Website and app, English and Arabic.
 *   Migration 209 (orders.pay_cart_id). The app needs a new build (next build number).
 *   node scripts/patch-card-basket.js            dry run
 *   node scripts/patch-card-basket.js --write    applies it
 */
const DONE = 'Then build the website, push and deploy (the deploy runs migration 209); then build and install the app with the next build number.';
const M = "patch-card-basket";
const FILES = [
{
"path": "services/api/src/modules/order/routes.js",
"edits": [
{
"old": "    const supplierSubOrders = cardPayment ? [] : await card.insertSubOrders(client, orderId, lineGroups);\n    if (cardPayment) await card.holdForPayment(client, orderId, lineGroups, paymentMethod);\n",
"new": "    const supplierSubOrders = cardPayment ? [] : await card.insertSubOrders(client, orderId, lineGroups);\n    if (cardPayment) await card.holdForPayment(client, orderId, lineGroups, paymentMethod, typeof req.body?.cartId === 'string' ? req.body.cartId : null);      // patch-card-basket: the basket keeps its lines until paid\n"
}
]
},
{
"path": "services/api/src/modules/payment/apsRoutes.js",
"edits": [
{
"old": "\n// patch-card-payment-test: Admin > Payment providers > Amazon Payment Services > \"Who can pay by card\" (off / test buyers / live)",
"new": "\n// patch-card-basket: \"Cancel and back to basket\": the buyer (or the guest with the order's email) cancels an order still waiting for its card payment\nrouter.post('/cancel', optionalAuth, express.json({ limit: '8kb' }), async (req, res, next) => {\n  try {\n    const order = await orderFor(req, req.body?.orderId);\n    if (!order) return res.status(404).json({ error: 'Order not found', code: 'not_found' });\n    const r = await card.buyerCancel(order.id);\n    if (r.paid) return res.status(409).json({ error: 'This order is already paid.', code: 'payment_paid' });\n    if (r.askLater) return res.status(503).json({ error: 'We could not check the payment with Amazon right now. Please try again in a minute.', code: 'payment_check_later' });\n    return res.json({ cancelled: true, orderId: order.id });\n  } catch (err) { next(err); }\n});\n\n// patch-card-payment-test: Admin > Payment providers > Amazon Payment Services > \"Who can pay by card\" (off / test buyers / live)"
}
]
},
{
"path": "services/api/src/modules/payment/cardOrders.js",
"edits": [
{
"old": "/** The order waits for its card payment: its lines are kept, its parts are created later. */\nasync function holdForPayment(client, orderId, groups, paymentMethodId) {\n  await client.query(\n    `UPDATE orders SET status = 'to_pay', payment_status = 'awaiting', payment_due_at = now() + make_interval(mins => $3), pending_lines = $2::jsonb, payment_method_id = $4 WHERE id = $1`,\n    [orderId, JSON.stringify(groups), MINUTES(), paymentMethodId]);\n}",
"new": "/** The order waits for its card payment: its lines are kept, its parts are created later. */\nasync function holdForPayment(client, orderId, groups, paymentMethodId, cartId = null) {\n  await client.query(\n    `UPDATE orders SET status = 'to_pay', payment_status = 'awaiting', payment_due_at = now() + make_interval(mins => $3), pending_lines = $2::jsonb, payment_method_id = $4, pay_cart_id = $5 WHERE id = $1`,\n    [orderId, JSON.stringify(groups), MINUTES(), paymentMethodId, cartId ? String(cartId).slice(0, 100) : null]);\n}\n\n/** patch-card-basket: once paid, the ordered lines leave the basket the order came from (only that buyer's basket, or the guest basket of a\n *  guest order; a basket merged into the account basket is followed), and its promo code is taken off (it was used by this order). */\nasync function clearPaidFromBasket(client, order, groups) {\n  if (!order.pay_cart_id) return;\n  const ids = [...new Set(groups.flatMap((g) => g.items || []).map((i) => i.productId))];\n  if (ids.length === 0) return;\n  let { rows: [cart] } = await client.query('SELECT id, buyer_id, merged_into FROM carts WHERE id = $1', [order.pay_cart_id]);\n  if (cart && cart.merged_into) ({ rows: [cart] } = await client.query('SELECT id, buyer_id, merged_into FROM carts WHERE id = $1', [cart.merged_into]));\n  if (!cart || (cart.buyer_id || null) !== (order.buyer_id || null)) return;\n  await client.query('DELETE FROM cart_items WHERE cart_id = $1 AND product_id = ANY($2::text[])', [cart.id, ids]);\n  await client.query('UPDATE carts SET applied_promo_code = NULL, updated_at = now() WHERE id = $1', [cart.id]);\n}"
},
{
"old": "    await client.query(`UPDATE orders SET status = 'to_ship', payment_status = 'paid', paid_at = now(), pending_lines = NULL WHERE id = $1`, [orderId]);\n    await client.query('COMMIT');",
"new": "    await client.query(`UPDATE orders SET status = 'to_ship', payment_status = 'paid', paid_at = now(), pending_lines = NULL WHERE id = $1`, [orderId]);\n    await client.query('SAVEPOINT basket');      // patch-card-basket: the basket is tidied best-effort; it never stops the payment being recorded\n    try { await clearPaidFromBasket(client, order, groups); await client.query('RELEASE SAVEPOINT basket'); } catch (err) { await client.query('ROLLBACK TO SAVEPOINT basket'); console.error('[card] basket after payment (non-fatal):', err.message); }\n    await client.query('COMMIT');"
},
{
"old": "\n/** Every minute: unpaid orders past their time. Amazon is asked first, so a payment made at the last second is never lost. */",
"new": "\n/** patch-card-basket: the buyer cancels an order still waiting for its card payment (\"Cancel and back to basket\"). Amazon is asked first\n *  about every attempt: a payment that went through is recorded (never cancelled); if Amazon cannot be asked, nothing is cancelled. */\nasync function buyerCancel(orderId) {\n  const { rows: [o] } = await db.query('SELECT id, payment_status FROM orders WHERE id = $1', [orderId]);\n  if (!o) return { notFound: true };\n  if (o.payment_status === 'paid') return { paid: true };\n  if (o.payment_status !== 'awaiting') return { cancelled: true, already: true };\n  const { rows: txs } = await db.query(`SELECT * FROM payment_transactions WHERE order_id = $1 AND status IN ('pending', 'failed') ORDER BY id DESC`, [orderId]);\n  for (const tx of txs) {\n    let st;\n    try { st = await aps.checkStatus(tx.merchant_reference); } catch (err) { return { askLater: true }; }\n    if (st.state === 'paid' && (st.data.amount === undefined || String(st.data.amount) === String(tx.gateway_amount))) {\n      await db.query(`UPDATE payment_transactions SET status = 'paid', fort_id = COALESCE($2, fort_id), response_code = '14000', response_message = 'Paid (confirmed by status check)', updated_at = now() WHERE id = $1`, [tx.id, st.data.fort_id || null]);\n      await finalizePaidOrder(orderId);\n      return { paid: true };\n    }\n  }\n  return (await cancelUnpaid(orderId)) ? { cancelled: true } : { cancelled: true, already: true };      // the same as time over: the order is cancelled, nothing charged\n}\n\n/** Every minute: unpaid orders past their time. Amazon is asked first, so a payment made at the last second is never lost. */"
},
{
"old": "\nmodule.exports = { MINUTES, isCardChoice, insertSubOrders, holdForPayment, paymentSummary, pendingItems, finalizePaidOrder, cancelUnpaid, recordApsAnswer, expireUnpaidOrders, startScheduledCardPaymentCheck, linkKey };\n",
"new": "\nmodule.exports = { MINUTES, isCardChoice, insertSubOrders, holdForPayment, buyerCancel, clearPaidFromBasket, paymentSummary, pendingItems, finalizePaidOrder, cancelUnpaid, recordApsAnswer, expireUnpaidOrders, startScheduledCardPaymentCheck, linkKey };\n"
}
]
},
{
"path": "services/api/db/migrations/209_card_order_basket.sql",
"create": "-- patch-card-basket: the basket a card order came from. Its ordered lines leave that basket only when Amazon confirms the payment,\n-- so a buyer who leaves the payment page or is declined still has the parts in the basket. Safe to run twice.\nALTER TABLE orders ADD COLUMN IF NOT EXISTS pay_cart_id TEXT;\n"
},
{
"path": "apps/web-storefront/app/cardPayment.test.tsx",
"edits": [
{
"old": "// confirmed (asks again by itself), opened from \"Pay now\", and time over.\nconst m = vi.hoisted(() => ({ status: vi.fn(), start: vi.fn(), params: new URLSearchParams(\"order=LP-1\"), user: { current: { id: \"u1\" } as { id: string } | null } }));\nvi.mock(\"@/components/AuthProvider\", () => ({ useAuth: () => ({ user: m.user.current, isLoading: false }), getAuthToken: () => (m.user.current ? \"tok\" : null) }));\nvi.mock(\"next/navigation\", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => m.params, usePathname: () => \"/checkout/payment\" }));\nvi.mock(\"@/lib/api\", () => ({ fetchCardPaymentStatus: (...a: unknown[]) => m.status(...a), startCardPayment: (...a: unknown[]) => m.start(...a) }));\nimport { LangProvider } from \"@/components/LangProvider\";",
"new": "// confirmed (asks again by itself), opened from \"Pay now\", and time over.\nconst m = vi.hoisted(() => ({ status: vi.fn(), start: vi.fn(), cancel: vi.fn(), refreshCart: vi.fn(async () => {}), push: vi.fn(), params: new URLSearchParams(\"order=LP-1\"), user: { current: { id: \"u1\" } as { id: string } | null } }));\nvi.mock(\"@/components/AuthProvider\", () => ({ useAuth: () => ({ user: m.user.current, isLoading: false }), getAuthToken: () => (m.user.current ? \"tok\" : null) }));\nvi.mock(\"next/navigation\", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => m.params, usePathname: () => \"/checkout/payment\" }));\nvi.mock(\"@/lib/api\", () => ({ fetchCardPaymentStatus: (...a: unknown[]) => m.status(...a), startCardPayment: (...a: unknown[]) => m.start(...a), cancelCardPayment: (...a: unknown[]) => m.cancel(...a) }));\nvi.mock(\"@/components/CartProvider\", () => ({ useCart: () => ({ refreshCart: m.refreshCart }) }));\nvi.mock(\"@/components/useLocRouter\", () => ({ useLocRouter: () => ({ push: m.push, replace: vi.fn() }) }));\nimport { LangProvider } from \"@/components/LangProvider\";"
},
{
"old": "const show = (lang: \"en\" | \"ar\" = \"en\") => render(<LangProvider lang={lang}><CardPaymentPage /></LangProvider>);\nbeforeEach(() => { m.status.mockReset(); m.start.mockReset(); m.params = new URLSearchParams(\"order=LP-1\"); m.user.current = { id: \"u1\" }; });\n",
"new": "const show = (lang: \"en\" | \"ar\" = \"en\") => render(<LangProvider lang={lang}><CardPaymentPage /></LangProvider>);\nbeforeEach(() => { m.status.mockReset(); m.start.mockReset(); m.cancel.mockReset(); m.refreshCart.mockClear(); m.push.mockReset(); m.params = new URLSearchParams(\"order=LP-1\"); m.user.current = { id: \"u1\" }; });\n"
},
{
"old": "    vi.useRealTimers();\n  });\n});\n",
"new": "    vi.useRealTimers();\n  });\n});\n\ndescribe(\"Cancel and back to basket (patch-card-basket)\", () => {\n  it(\"declined: the basket is kept, and cancelling ends the order and opens the basket\", async () => {\n    m.status.mockResolvedValue(st({ status: \"failed\", lastError: \"Declined\" }));\n    m.cancel.mockResolvedValue(undefined);\n    show();\n    expect(await screen.findByTestId(\"basket-kept\")).toBeTruthy();\n    fireEvent.click(screen.getByTestId(\"cancel-back\"));\n    expect(await screen.findByText(\"Back to your basket\")).toBeTruthy();\n    expect(m.cancel).toHaveBeenCalledWith(\"LP-1\", { token: \"tok\", guestEmail: null });\n    expect(m.refreshCart).toHaveBeenCalled();\n    fireEvent.click(screen.getByTestId(\"go-basket\"));\n    expect(m.push).toHaveBeenCalledWith(\"/cart\");\n  });\n  it(\"it turned out paid: shows Payment received instead\", async () => {\n    m.status.mockResolvedValueOnce(st({})).mockResolvedValue(st({ status: \"paid\" }));\n    m.cancel.mockRejectedValue(Object.assign(new Error(\"This order is already paid.\"), { code: \"payment_paid\" }));\n    m.params = new URLSearchParams(\"order=LP-1&pay=1\");\n    show();\n    fireEvent.click(await screen.findByTestId(\"cancel-back\"));\n    expect(await screen.findByText(\"Payment received\")).toBeTruthy();\n    await waitFor(() => expect(m.refreshCart).toHaveBeenCalled());      // a paid order's lines leave the basket\n  });\n  it(\"Amazon could not be asked: says so and cancels nothing\", async () => {\n    m.status.mockResolvedValue(st({}));\n    m.params = new URLSearchParams(\"order=LP-1&pay=1\");\n    m.cancel.mockRejectedValue(Object.assign(new Error(\"We could not check the payment with Amazon right now. Please try again in a minute.\"), { code: \"payment_check_later\" }));\n    show();\n    fireEvent.click(await screen.findByTestId(\"cancel-back\"));\n    expect(await screen.findByText(/try again in a minute/)).toBeTruthy();\n    expect(screen.queryByText(\"Back to your basket\")).toBeNull();\n  });\n});\n"
}
]
},
{
"path": "apps/web-storefront/app/checkout/page.tsx",
"edits": [
{
"old": "      track(\"purchase\", { transaction_id: order.id, value: order.total, currency: order.currencyCode, items: cart.items.map((i) => ({ item_id: i.productId, item_name: i.name, price: i.price, quantity: i.quantity })) });      // patch-seo-launch\n      clearAfterOrder(items.map((i) => i.productId));\n      // patch-card-payment-screens: a card order is paid now: on to Amazon's page (the result page comes back here after it)\n      if (order.payment?.method === \"card\") {",
"new": "      track(\"purchase\", { transaction_id: order.id, value: order.total, currency: order.currencyCode, items: cart.items.map((i) => ({ item_id: i.productId, item_name: i.name, price: i.price, quantity: i.quantity })) });      // patch-seo-launch\n      // patch-card-payment-screens: a card order is paid now: on to Amazon's page (the result page comes back here after it)\n      // patch-card-basket: the basket keeps its lines until Amazon confirms the payment (the server takes them out then)\n      if (order.payment?.method === \"card\") {"
},
{
"old": "      }\n      router.push(`/checkout/confirmation?orderId=${encodeURIComponent(order.id)}${user ? \"\" : `&guestEmail=${encodeURIComponent(guestEmail.trim())}`}`);",
"new": "      }\n      clearAfterOrder(items.map((i) => i.productId));\n      router.push(`/checkout/confirmation?orderId=${encodeURIComponent(order.id)}${user ? \"\" : `&guestEmail=${encodeURIComponent(guestEmail.trim())}`}`);"
}
]
},
{
"path": "apps/web-storefront/app/checkout/payment/page.tsx",
"edits": [
{
"old": "import { useT } from \"@/components/LangProvider\";\nimport { fetchCardPaymentStatus, startCardPayment, type CardPaymentStatus } from \"@/lib/api\";\nimport { cardViewOf, minutesLeft as mmss, type CardView } from \"@/lib/cardPayment\";",
"new": "import { useT } from \"@/components/LangProvider\";\nimport { useCart } from \"@/components/CartProvider\";\nimport { useLocRouter } from \"@/components/useLocRouter\";\nimport { cancelCardPayment, fetchCardPaymentStatus, startCardPayment, type CardPaymentStatus } from \"@/lib/api\";\nimport { cardViewOf, minutesLeft as mmss, type CardView } from \"@/lib/cardPayment\";"
},
{
"old": "  const [busy, setBusy] = useState(false);\n  const [now, setNow] = useState(() => Date.now());",
"new": "  const [busy, setBusy] = useState(false);\n  // patch-card-basket: the basket kept its lines; \"Cancel and back to basket\" ends the unpaid order, and a paid one takes them out\n  const { refreshCart } = useCart();\n  const router = useLocRouter();\n  const [cancelled, setCancelled] = useState(false);\n  const [now, setNow] = useState(() => Date.now());"
},
{
"old": "  }, [isLoading, orderId, load]);\n  const view: CardView = error && !status ? \"error\" : cardViewOf(status, now + skew, params.get(\"pay\") === \"1\");\n  // still being confirmed: ask again every few seconds (for a few minutes), and keep the time left ticking",
"new": "  }, [isLoading, orderId, load]);\n  const view: CardView | \"cancelled\" = cancelled ? \"cancelled\" : error && !status ? \"error\" : cardViewOf(status, now + skew, params.get(\"pay\") === \"1\");\n  useEffect(() => { if (view === \"paid\") refreshCart().catch(() => {}); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps\n  // still being confirmed: ask again every few seconds (for a few minutes), and keep the time left ticking"
},
{
"old": "  };\n  const left = status?.payment?.dueAt ? new Date(status.payment.dueAt).getTime() - (now + skew) : 0;\n  const orderHref = `/orders/${encodeURIComponent(orderId)}${!user && guest ? `?guestEmail=${encodeURIComponent(guest)}` : \"\"}`;\n  const amount = status ? `${status.currencyCode || \"USD\"} ${Number(status.total).toFixed(2)}` : \"\";\n  const btn = \"inline-flex min-h-12 items-center justify-center rounded-[10px] px-6 font-bold\";\n  const icon = (bg: string, fg: string, ch: string) => <div aria-hidden=\"true\" className=\"mx-auto mb-4 grid size-16 place-items-center rounded-full text-3xl font-black\" style={{ background: bg, color: fg }}>{ch}</div>;",
"new": "  };\n  const btn = \"inline-flex min-h-12 items-center justify-center rounded-[10px] px-6 font-bold\";\n  const cancelBack = async () => {\n    setBusy(true); setError(null);\n    try {\n      await cancelCardPayment(orderId, who());\n      setCancelled(true); setBusy(false);\n      await refreshCart().catch(() => {});\n    } catch (e) {\n      setBusy(false);\n      if ((e as { code?: string }).code === \"payment_paid\") { load(); return; }      // it went through after all: show it as paid\n      setError(e instanceof Error && e.message ? e.message : t(\"card_start_error\"));\n    }\n  };\n  const cancelButton = <button type=\"button\" data-testid=\"cancel-back\" disabled={busy} onClick={cancelBack} className={`${btn} border-[1.5px] border-navy text-navy hover:bg-chalk disabled:opacity-50`}>{t(\"card_cancel_back\")}</button>;\n  const keptNote = <p data-testid=\"basket-kept\" className=\"mx-auto mt-6 max-w-md rounded-[12px] border border-line bg-[#f8fafc] px-4 py-3 text-start text-sm text-ink\">🛒 {t(\"card_basket_kept\")}</p>;\n  const left = status?.payment?.dueAt ? new Date(status.payment.dueAt).getTime() - (now + skew) : 0;\n  const orderHref = `/orders/${encodeURIComponent(orderId)}${!user && guest ? `?guestEmail=${encodeURIComponent(guest)}` : \"\"}`;\n  const amount = status ? `${status.currencyCode || \"USD\"} ${Number(status.total).toFixed(2)}` : \"\";\n  const icon = (bg: string, fg: string, ch: string) => <div aria-hidden=\"true\" className=\"mx-auto mb-4 grid size-16 place-items-center rounded-full text-3xl font-black\" style={{ background: bg, color: fg }}>{ch}</div>;"
},
{
"old": "          <button type=\"button\" data-testid=\"pay-again\" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t(\"card_taking_you\") : `${t(\"card_try_again\")} · ${amount}`}</button>\n          <Link href={orderHref} className={`${btn} border-[1.5px] border-navy text-navy hover:bg-chalk`}>{t(\"card_see_order\")}</Link>\n        </div>\n      </>}",
"new": "          <button type=\"button\" data-testid=\"pay-again\" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t(\"card_taking_you\") : `${t(\"card_try_again\")} · ${amount}`}</button>\n          {cancelButton}\n        </div>\n        {keptNote}\n      </>}"
},
{
"old": "        <div className=\"mt-7 flex flex-wrap justify-center gap-3\">\n          <button type=\"button\" data-testid=\"pay-again\" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t(\"card_taking_you\") : `${t(\"card_pay_now\")} · ${amount}`}</button>\n          <Link href={orderHref} className={`${btn} border-[1.5px] border-navy text-navy hover:bg-chalk`}>{t(\"card_see_order\")}</Link>\n        </div>\n      </>}\n      {view === \"waiting\" && <>",
"new": "        <div className=\"mt-7 flex flex-wrap justify-center gap-3\">\n          <button type=\"button\" data-testid=\"pay-again\" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t(\"card_taking_you\") : `${t(\"card_pay_now\")} · ${amount}`}</button>\n          {cancelButton}\n        </div>\n        {keptNote}\n      </>}\n      {view === \"waiting\" && <>"
},
{
"old": "        <div className=\"mt-7 flex flex-wrap justify-center gap-3\">\n          <button type=\"button\" data-testid=\"pay-again\" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t(\"card_taking_you\") : `${t(\"card_pay_now\")} · ${amount}`}</button>\n          <Link href={orderHref} className={`${btn} border-[1.5px] border-navy text-navy hover:bg-chalk`}>{t(\"card_see_order\")}</Link>\n        </div>\n      </>}\n      {view === \"over\" && <>",
"new": "        <div className=\"mt-7 flex flex-wrap justify-center gap-3\">\n          <button type=\"button\" data-testid=\"pay-again\" disabled={busy} onClick={payAgain} className={`${btn} bg-signal text-on-signal hover:bg-signal-dark disabled:opacity-50`}>{busy ? t(\"card_taking_you\") : `${t(\"card_pay_now\")} · ${amount}`}</button>\n          {cancelButton}\n        </div>\n        {keptNote}\n      </>}\n      {view === \"cancelled\" && <>\n        {icon(\"#e3f2ea\", \"#0f6b49\", \"↺\")}\n        <h1 className=\"text-[clamp(26px,4vw,36px)] font-bold tracking-tight text-navy\">{t(\"card_cancelled_title\")}</h1>\n        <p className=\"mt-3 text-ink\">{t(\"card_cancelled_body\")}</p>\n        <div className=\"mt-7\"><button type=\"button\" data-testid=\"go-basket\" onClick={() => router.push(\"/cart\")} className={`${btn} bg-navy text-white hover:opacity-90`}>{t(\"card_back_to_cart\")}</button></div>\n      </>}\n      {view === \"over\" && <>"
}
]
},
{
"path": "apps/web-storefront/lib/api.ts",
"edits": [
{
"old": "  return body.url as string;\n}",
"new": "  return body.url as string;\n}\n/** patch-card-basket: \"Cancel and back to basket\": cancels an order still waiting for its card payment (Amazon is asked first by the server).\n *  Throws with code \"payment_paid\" when it turned out to be paid, \"payment_check_later\" when Amazon could not be asked. */\nexport async function cancelCardPayment(orderId: string, who: PayWho): Promise<void> {\n  const res = await netFetch(`${API_BASE_URL}/payment/aps/cancel`, {\n    method: \"POST\",\n    headers: { \"Content-Type\": \"application/json\", ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}) },\n    body: JSON.stringify({ orderId, ...(who.guestEmail ? { guestEmail: who.guestEmail } : {}) }),\n  });\n  if (res.ok) return;\n  const body = await res.json().catch(() => ({}));\n  const e = new Error(apiMessage(body.error) || apiMessage(`Failed to cancel (${res.status})`)) as Error & { code?: string }; e.code = body.code; throw e;\n}"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  card_over_title: \"The time to pay is over\",\n  card_over_body: \"The order was cancelled and nothing was charged. Your parts went back on sale.\",\n  card_time_left: \"Your parts are held for {time} more.\",",
"new": "  card_over_title: \"The time to pay is over\",\n  card_over_body: \"The order was cancelled and nothing was charged. Your parts are still in your basket.\",\n  card_time_left: \"Your parts are held for {time} more.\","
},
{
"old": "  card_start_error: \"The payment page could not be opened. Please try again.\",\n  fill_every_field: \"Please fill in every field.\",",
"new": "  card_start_error: \"The payment page could not be opened. Please try again.\",\n  // patch-card-basket\n  card_cancel_back: \"Cancel and back to basket\",\n  card_cancelled_title: \"Back to your basket\",\n  card_cancelled_body: \"The order was cancelled and nothing was charged. Your parts are in your basket.\",\n  card_basket_kept: \"Your basket still has these parts. They leave it only when the payment goes through.\",\n  fill_every_field: \"Please fill in every field.\","
},
{
"old": "  card_over_title: \"انتهى وقت الدفع\",\n  card_over_body: \"أُلغي الطلب ولم يُخصم أي مبلغ، وعادت القطع للبيع.\",\n  card_time_left: \"قطعك محجوزة لمدة {time} أخرى.\",",
"new": "  card_over_title: \"انتهى وقت الدفع\",\n  card_over_body: \"أُلغي الطلب ولم يُخصم أي مبلغ، وما زالت القطع في سلتك.\",\n  card_time_left: \"قطعك محجوزة لمدة {time} أخرى.\","
},
{
"old": "  card_start_error: \"تعذّر فتح صفحة الدفع. حاول مرة أخرى.\",\n  fill_every_field: \"يرجى تعبئة جميع الحقول.\",",
"new": "  card_start_error: \"تعذّر فتح صفحة الدفع. حاول مرة أخرى.\",\n  // patch-card-basket\n  card_cancel_back: \"إلغاء والعودة إلى السلة\",\n  card_cancelled_title: \"عدت إلى سلتك\",\n  card_cancelled_body: \"أُلغي الطلب ولم يُخصم أي مبلغ. قطعك في سلتك.\",\n  card_basket_kept: \"ما زالت هذه القطع في سلتك، ولا تخرج منها إلا بعد نجاح الدفع.\",\n  fill_every_field: \"يرجى تعبئة جميع الحقول.\","
}
]
},
{
"path": "apps/mobile/lib/services/api_client.dart",
"edits": [
{
"old": "\n  /// Where an order's card payment stands: { orderId, total, currencyCode, status, payment: { status, dueAt, card, lastError }, serverTime }.",
"new": "\n  /// patch-card-basket: \"Cancel and back to basket\": cancels an order still waiting for its card payment (the server asks Amazon first).\n  /// Throws an ApiException with code 'payment_paid' when it turned out to be paid, 'payment_check_later' when Amazon could not be asked.\n  Future<void> cancelCardPayment(String orderId, {String? guestEmail}) async {\n    final signIn = guestEmail == null ? await const FlutterSecureStorage().read(key: 'leap_auth_token') : null;\n    final response = await _client.post(\n      Uri.parse('$baseUrl/payment/aps/cancel'),\n      headers: _authHeaders(signIn),\n      body: jsonEncode({'orderId': orderId, if (guestEmail != null) 'guestEmail': guestEmail}),\n    );\n    if (response.statusCode < 400) return;\n    Map<String, dynamic> body = {};\n    try { body = jsonDecode(response.body) as Map<String, dynamic>; } catch (_) {}\n    throw ApiException(body['error'] as String? ?? 'Failed to cancel (${response.statusCode})', code: body['code'] as String?);\n  }\n\n  /// Where an order's card payment stands: { orderId, total, currencyCode, status, payment: { status, dueAt, card, lastError }, serverTime }."
}
]
},
{
"path": "apps/mobile/lib/features/checkout/card_payment_screen.dart",
"edits": [
{
"old": "import 'package:go_router/go_router.dart';\nimport 'package:url_launcher/url_launcher.dart';",
"new": "import 'package:go_router/go_router.dart';\nimport 'package:provider/provider.dart';\nimport '../../core/cart_state.dart';      // patch-card-basket\nimport 'package:url_launcher/url_launcher.dart';"
},
{
"old": "\nenum _View { loading, topay, waiting, paid, failed, over, error }\n\nclass _CardPaymentScreenState extends State<CardPaymentScreen> with WidgetsBindingObserver {\n  Map<String, dynamic>? _status;\n  String? _error;\n  bool _opening = false;\n  bool _amazonOpen = false;\n  Timer? _poll;",
"new": "\nenum _View { loading, topay, waiting, paid, failed, over, error, cancelled }\n\nclass _CardPaymentScreenState extends State<CardPaymentScreen> with WidgetsBindingObserver {\n  Map<String, dynamic>? _status;\n  String? _error;\n  bool _opening = false;\n  bool _amazonOpen = false;\n  bool _cancelled = false;      // patch-card-basket: after \"Cancel and back to basket\"\n  bool _cartRefreshed = false;\n  Timer? _poll;"
},
{
"old": "      final v = _view;\n      if (_amazonOpen && (v == _View.paid || v == _View.failed || v == _View.over)) {",
"new": "      final v = _view;\n      if (v == _View.paid && !_cartRefreshed) {      // patch-card-basket: the paid lines left the basket on the server\n        _cartRefreshed = true;\n        context.read<CartState>().refresh(silent: true).catchError((_) {});\n      }\n      if (_amazonOpen && (v == _View.paid || v == _View.failed || v == _View.over)) {"
},
{
"old": "\n  _View get _view {\n    if (_status == null) return _error != null ? _View.error : _View.loading;",
"new": "\n  // patch-card-basket: cancels the unpaid order (the server asks Amazon first); the basket still has the parts\n  Future<void> _cancelBack() async {\n    setState(() { _opening = true; _error = null; });\n    try {\n      await ApiClient().cancelCardPayment(widget.orderId, guestEmail: widget.guestEmail);\n      if (!mounted) return;\n      setState(() => _cancelled = true);\n      context.read<CartState>().refresh(silent: true).catchError((_) {});\n    } on ApiException catch (e) {\n      if (e.code == 'payment_paid') { await _load(); return; }      // it went through after all: show it as paid\n      if (mounted) setState(() => _error = e.message);\n    } catch (_) {\n      if (mounted) setState(() => _error = trRead(context, 'card_start_error'));\n    } finally {\n      if (mounted) setState(() => _opening = false);\n    }\n  }\n\n  _View get _view {\n    if (_cancelled) return _View.cancelled;\n    if (_status == null) return _error != null ? _View.error : _View.loading;"
},
{
"old": "    );\n    final seeOrder = OutlinedButton(onPressed: () => context.go(_orderPath), child: Text(tr(context, 'card_see_order')));\n    final timeLeft = Text(tr(context, 'card_time_left').replaceAll('{time}', _mmss(_left)), textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700));",
"new": "    );\n    final seeOrder = OutlinedButton(onPressed: _opening ? null : _cancelBack, child: Text(tr(context, 'card_cancel_back')));      // patch-card-basket\n    final keptNote = Padding(\n      padding: const EdgeInsets.only(top: 14),\n      child: Text('🛒 ${tr(context, 'card_basket_kept')}', textAlign: TextAlign.center, style: TextStyle(fontSize: 12.5, color: pal.muted)),\n    );\n    final timeLeft = Text(tr(context, 'card_time_left').replaceAll('{time}', _mmss(_left)), textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700));"
},
{
"old": "          const SizedBox(height: 8),\n          seeOrder,\n        ];\n      case _View.waiting:",
"new": "          const SizedBox(height: 8),\n          seeOrder,\n          keptNote,\n        ];\n      case _View.waiting:"
},
{
"old": "          const SizedBox(height: 8),\n          seeOrder,\n        ];\n      case _View.topay:",
"new": "          const SizedBox(height: 8),\n          seeOrder,\n          keptNote,\n        ];\n      case _View.topay:"
},
{
"old": "          const SizedBox(height: 8),\n          seeOrder,\n        ];\n      case _View.over:",
"new": "          const SizedBox(height: 8),\n          seeOrder,\n          keptNote,\n        ];\n      case _View.cancelled:\n        body = [\n          Center(child: _circle(const Color(0xFFE3F2EA), const Color(0xFF0F6B49), Icons.undo_rounded)),\n          const SizedBox(height: 14),\n          Text(tr(context, 'card_cancelled_title'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),\n          const SizedBox(height: 10),\n          Text(tr(context, 'card_cancelled_body'), textAlign: TextAlign.center),\n          const SizedBox(height: 22),\n          ElevatedButton(onPressed: () => context.go('/cart'), child: Text(tr(context, 'nav_cart'))),\n        ];\n      case _View.over:"
}
]
},
{
"path": "apps/mobile/lib/features/checkout/checkout_screen.dart",
"edits": [
{
"old": "      }\n      await cart.clearAfterOrder();\n      // patch-card-payment-screens: a card order is paid now, on Amazon's page (opened inside the app)\n      final payment = result['payment'];\n      if (mounted && payment is Map && payment['method'] == 'card') {\n        final guestQuery = auth.isLoggedIn ? '' : '&guestEmail=${Uri.encodeQueryComponent(_guestEmailController.text.trim())}';\n        context.go('/pay/${result['id']}?start=1$guestQuery');\n        return;\n      }\n      if (mounted) {",
"new": "      }\n      // patch-card-payment-screens: a card order is paid now, on Amazon's page (opened inside the app)\n      // patch-card-basket: the basket keeps its lines until Amazon confirms the payment (the server takes them out then)\n      final payment = result['payment'];\n      if (payment is Map && payment['method'] == 'card') {\n        if (mounted) {\n          final guestQuery = auth.isLoggedIn ? '' : '&guestEmail=${Uri.encodeQueryComponent(_guestEmailController.text.trim())}';\n          context.go('/pay/${result['id']}?start=1$guestQuery');\n        }\n        return;\n      }\n      await cart.clearAfterOrder();\n      if (mounted) {"
}
]
},
{
"path": "apps/mobile/lib/core/app_strings.dart",
"edits": [
{
"old": "    'card_over_title': {'en': 'The time to pay is over', 'ar': 'انتهى وقت الدفع'},\n    'card_over_body': {'en': 'The order was cancelled and nothing was charged. Your parts went back on sale.', 'ar': 'أُلغي الطلب ولم يُخصم أي مبلغ، وعادت القطع للبيع.'},\n    'card_time_left': {'en': 'Your parts are held for {time} more.', 'ar': 'قطعك محجوزة لمدة {time} أخرى.'},\n    'card_try_again': {'en': 'Try again', 'ar': 'حاول مرة أخرى'},\n    'card_pay_now': {'en': 'Pay now', 'ar': 'ادفع الآن'},\n    'card_see_order': {'en': 'See my order', 'ar': 'عرض طلبي'},\n    'card_order_waiting': {'en': 'This order is waiting for your card payment.', 'ar': 'هذا الطلب بانتظار الدفع بالبطاقة.'},\n    'card_start_error': {'en': 'The payment page could not be opened. Please try again.', 'ar': 'تعذّر فتح صفحة الدفع. حاول مرة أخرى.'},\n    'please_enter_email_order': {'en': 'Please enter an email for your order confirmation.', 'ar': 'يرجى إدخال بريد إلكتروني لتأكيد طلبك.'},",
"new": "    'card_over_title': {'en': 'The time to pay is over', 'ar': 'انتهى وقت الدفع'},\n    'card_over_body': {'en': 'The order was cancelled and nothing was charged. Your parts are still in your basket.', 'ar': 'أُلغي الطلب ولم يُخصم أي مبلغ، وما زالت القطع في سلتك.'},\n    'card_time_left': {'en': 'Your parts are held for {time} more.', 'ar': 'قطعك محجوزة لمدة {time} أخرى.'},\n    'card_try_again': {'en': 'Try again', 'ar': 'حاول مرة أخرى'},\n    'card_pay_now': {'en': 'Pay now', 'ar': 'ادفع الآن'},\n    'card_see_order': {'en': 'See my order', 'ar': 'عرض طلبي'},\n    'card_order_waiting': {'en': 'This order is waiting for your card payment.', 'ar': 'هذا الطلب بانتظار الدفع بالبطاقة.'},\n    'card_start_error': {'en': 'The payment page could not be opened. Please try again.', 'ar': 'تعذّر فتح صفحة الدفع. حاول مرة أخرى.'},\n    // patch-card-basket\n    'card_cancel_back': {'en': 'Cancel and back to basket', 'ar': 'إلغاء والعودة إلى السلة'},\n    'card_cancelled_title': {'en': 'Back to your basket', 'ar': 'عدت إلى سلتك'},\n    'card_cancelled_body': {'en': 'The order was cancelled and nothing was charged. Your parts are in your basket.', 'ar': 'أُلغي الطلب ولم يُخصم أي مبلغ. قطعك في سلتك.'},\n    'card_basket_kept': {'en': 'Your basket still has these parts. They leave it only when the payment goes through.', 'ar': 'ما زالت هذه القطع في سلتك، ولا تخرج منها إلا بعد نجاح الدفع.'},\n    'please_enter_email_order': {'en': 'Please enter an email for your order confirmation.', 'ar': 'يرجى إدخال بريد إلكتروني لتأكيد طلبك.'},"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
