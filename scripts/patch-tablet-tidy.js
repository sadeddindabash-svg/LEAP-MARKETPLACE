#!/usr/bin/env node
/* patch-tablet-tidy (website): three changes for a tablet held upright (768-1023 px wide); phones and computers as before.
 *   1. Checkout: no "Back to cart" at the top (it is under Place order), and the top as tight as the basket's.
 *   2. Footer (design B, confirmed with the person via mockup): everything in one row: the logo, My account, Useful links, and Shop with Help
 *      under it (was two columns with the right half empty).
 *   3. Compare (Wishlist): 2 parts at a time below 1024 px (was below 768 px); turned sideways, up to 4. The hint and note say so.
 *   node scripts/patch-tablet-tidy.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-tablet-tidy";
const FILES = [
{
"path": "apps/web-storefront/components/useCompareMax.test.tsx",
"edits": [
{
"old": "  it(\"4 on a computer or tablet, 2 on a phone\", () => { expect(renderHook(() => useCompareMax()).result.current).toBe(4); screenIs(true); expect(renderHook(() => useCompareMax()).result.current).toBe(2); });\n  it(\"asks about a screen under 768 px wide (767 and below)\", () => { renderHook(() => useCompareMax()); expect(queries).toEqual([\"(max-width: 767px)\"]); });\n  it(\"follows the screen when it is turned or resized, both ways\", () => { const { result } = renderHook(() => useCompareMax()); expect(result.current).toBe(4); turn(true); expect(result.current).toBe(2); turn(false); expect(result.current).toBe(4); });",
"new": "  it(\"4 on a computer or tablet, 2 on a phone\", () => { expect(renderHook(() => useCompareMax()).result.current).toBe(4); screenIs(true); expect(renderHook(() => useCompareMax()).result.current).toBe(2); });\n  it(\"asks about a screen under 1024 px wide (a phone, or a tablet held upright; patch-tablet-tidy)\", () => { renderHook(() => useCompareMax()); expect(queries).toEqual([\"(max-width: 1023px)\"]); });\n  it(\"follows the screen when it is turned or resized, both ways\", () => { const { result } = renderHook(() => useCompareMax()); expect(result.current).toBe(4); turn(true); expect(result.current).toBe(2); turn(false); expect(result.current).toBe(4); });"
}
]
},
{
"path": "apps/web-storefront/components/useCompareMax.ts",
"edits": [
{
"old": "/**\n * How many parts can be picked for a comparison on THIS screen: 2 on a phone (under 768 px wide, held either way), 4 on a tablet or a computer. It starts at 4 (what the server draws) and changes after the page is shown,\n * and follows the screen if it is turned or resized.",
"new": "/**\n * How many parts can be picked for a comparison on THIS screen: 2 on a phone or a tablet held upright (under 1024 px wide; patch-tablet-tidy), 4 on a wider tablet or a computer. It starts at 4 (what the server draws) and changes after the page is shown,\n * and follows the screen if it is turned or resized."
}
]
},
{
"path": "apps/web-storefront/components/SiteFooter.tsx",
"edits": [
{
"old": "    <footer id=\"site-footer\" className=\"mt-16 bg-navy-deep text-[#e6edf2]\">\n      <div className=\"mx-auto grid max-w-7xl gap-8 px-4 pb-10 pt-14 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]\">\n        <div>\n          <Image src=\"/leap-logo.png\" alt=\"Leap Auto Parts\" width={64} height={64} className=\"rounded-full\" />\n          <p className=\"mt-3 max-w-56 text-[#a9bac6]\">{pickHomeText(footer?.text.tagline, lang, t(lang, \"footer_tagline\"))}</p>\n          <FooterSocial items={footer?.social ?? []} label={t(lang, \"footer_social\")} />\n        </div>\n        <nav aria-label={title(\"shop\", \"footer_shop\")}>\n          <h3 className={head}>{title(\"shop\", \"footer_shop\")}</h3>\n          <Link href=\"/\" className={link}>{t(lang, \"nav_home\")}</Link>\n          <Link href=\"/search\" className={link}>{t(lang, \"nav_products\")}</Link>\n        </nav>\n        <nav aria-label={title(\"account\", \"footer_my_account\")}>\n          <h3 className={head}>{title(\"account\", \"footer_my_account\")}</h3>\n          {ACCOUNT.map(([key, href]) => <Link key={href} href={href} className={link}>{t(lang, key)}</Link>)}\n        </nav>\n        <nav aria-label={title(\"help\", \"footer_help\")}>\n          <h3 className={head}>{title(\"help\", \"footer_help\")}</h3>\n          <Link href=\"/support\" className={link}>{t(lang, \"support\")}</Link>\n          <Link href=\"/contact\" className={link}>{t(lang, \"contact_us_title\")}</Link>\n        </nav>\n        <nav aria-label={title(\"useful\", \"footer_useful_links\")}>\n          <h3 className={head}>{title(\"useful\", \"footer_useful_links\")}</h3>",
"new": "    <footer id=\"site-footer\" className=\"mt-16 bg-navy-deep text-[#e6edf2]\">\n      {/* patch-tablet-tidy (design B): on a tablet held upright, everything in one row: the logo, My account, Useful links, and Shop with Help under it */}\n      <div className=\"mx-auto grid max-w-7xl gap-8 px-4 pb-10 pt-14 sm:px-8 md:max-lg:grid-cols-[1.15fr_1fr_1fr_1fr] md:max-lg:grid-rows-[auto_1fr] md:max-lg:gap-x-5 md:max-lg:pt-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]\">\n        <div className=\"md:max-lg:row-span-2\">\n          <Image src=\"/leap-logo.png\" alt=\"Leap Auto Parts\" width={64} height={64} className=\"rounded-full\" />\n          <p className=\"mt-3 max-w-56 text-[#a9bac6]\">{pickHomeText(footer?.text.tagline, lang, t(lang, \"footer_tagline\"))}</p>\n          <FooterSocial items={footer?.social ?? []} label={t(lang, \"footer_social\")} />\n        </div>\n        <nav aria-label={title(\"shop\", \"footer_shop\")} className=\"md:max-lg:col-start-4 md:max-lg:row-start-1\">\n          <h3 className={head}>{title(\"shop\", \"footer_shop\")}</h3>\n          <Link href=\"/\" className={link}>{t(lang, \"nav_home\")}</Link>\n          <Link href=\"/search\" className={link}>{t(lang, \"nav_products\")}</Link>\n        </nav>\n        <nav aria-label={title(\"account\", \"footer_my_account\")} className=\"md:max-lg:col-start-2 md:max-lg:row-span-2 md:max-lg:row-start-1\">\n          <h3 className={head}>{title(\"account\", \"footer_my_account\")}</h3>\n          {ACCOUNT.map(([key, href]) => <Link key={href} href={href} className={link}>{t(lang, key)}</Link>)}\n        </nav>\n        <nav aria-label={title(\"help\", \"footer_help\")} className=\"md:max-lg:col-start-4 md:max-lg:row-start-2\">\n          <h3 className={head}>{title(\"help\", \"footer_help\")}</h3>\n          <Link href=\"/support\" className={link}>{t(lang, \"support\")}</Link>\n          <Link href=\"/contact\" className={link}>{t(lang, \"contact_us_title\")}</Link>\n        </nav>\n        <nav aria-label={title(\"useful\", \"footer_useful_links\")} className=\"md:max-lg:col-start-3 md:max-lg:row-span-2 md:max-lg:row-start-1\">\n          <h3 className={head}>{title(\"useful\", \"footer_useful_links\")}</h3>"
}
]
},
{
"path": "apps/web-storefront/app/wishlistCompareMax.test.tsx",
"edits": [
{
"old": "\n// The wishlist's compare mode: at most 4 parts on a tablet or a computer, at most 2 on a phone (a screen under 768 px), whatever way the screen is turned.\nconst m = vi.hoisted(() => ({ items: { current: [] as unknown[] } }));",
"new": "\n// The wishlist's compare mode: at most 4 parts on a tablet or a computer, at most 2 on a phone or an upright tablet (a screen under 1024 px; patch-tablet-tidy), whatever way the screen is turned.\nconst m = vi.hoisted(() => ({ items: { current: [] as unknown[] } }));"
},
{
"old": "let listeners: Array<() => void> = []; let phone = false;\nfunction screenIs(isPhone: boolean) { phone = isPhone; window.matchMedia = vi.fn().mockImplementation((q: string) => ({ get matches() { return q.includes(\"max-width: 767px\") ? phone : false; }, media: q, addEventListener: (_: string, l: () => void) => { listeners.push(l); }, removeEventListener: (_: string, l: () => void) => { listeners = listeners.filter((x) => x !== l); }, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never; }\nconst turn = (isPhone: boolean) => act(() => { phone = isPhone; listeners.forEach((l) => l()); });",
"new": "let listeners: Array<() => void> = []; let phone = false;\nfunction screenIs(isPhone: boolean) { phone = isPhone; window.matchMedia = vi.fn().mockImplementation((q: string) => ({ get matches() { return q.includes(\"max-width: 1023px\") ? phone : false; }, media: q, addEventListener: (_: string, l: () => void) => { listeners.push(l); }, removeEventListener: (_: string, l: () => void) => { listeners = listeners.filter((x) => x !== l); }, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never; }\nconst turn = (isPhone: boolean) => act(() => { phone = isPhone; listeners.forEach((l) => l()); });"
},
{
"old": "  it(\"only 2 parts can be ticked: the others are disabled, a ticked one can be unticked, the hint says 2 at a time, the link compares the 2\", async () => {\n    screenIs(true); await open(); await waitFor(() => expect(screen.getByText(\"Pick 2 parts to compare. On a phone, 2 at a time.\")).toBeInTheDocument()); expect(screen.queryByText(\"Pick 2 to 4 parts to compare.\")).not.toBeInTheDocument();\n    tick(\"a\", \"b\"); for (const id of [\"c\", \"d\", \"e\"]) expect(box(id).disabled, id).toBe(true); expect(box(\"a\").disabled).toBe(false);\n    expect(screen.getByRole(\"link\", { name: \"Compare (2)\" }).getAttribute(\"href\")).toBe(\"/compare?ids=a,b\"); tick(\"a\"); expect(box(\"c\").disabled).toBe(false); tick(\"c\"); expect(screen.getByRole(\"link\", { name: \"Compare (2)\" }).getAttribute(\"href\")).toBe(\"/compare?ids=b,c\");\n  });\n  it(\"one ticked part is not enough to compare (the need-two message), on a phone too\", async () => { screenIs(true); await open(); tick(\"a\"); expect(screen.getByText(\"Pick at least 2 parts to compare.\")).toBeInTheDocument(); expect(screen.queryByRole(\"link\", { name: /^Compare \\(/ })).not.toBeInTheDocument(); });\n  it(\"the Arabic hint for a phone\", async () => { screenIs(true); await open(\"ar\"); await waitFor(() => expect(screen.getByText(\"اختر قطعتين للمقارنة. على الهاتف تُقارَن قطعتان في المرة الواحدة.\")).toBeInTheDocument()); });\n});\ndescribe(\"when the screen is turned or resized\", () => {\n  it(\"from a computer-size screen with 4 ticked to a phone-size one: only the first 2 stay ticked, and the link follows\", async () => {\n    await open(); tick(\"a\", \"b\", \"c\", \"d\"); turn(true); await waitFor(() => expect(screen.getByRole(\"link\", { name: \"Compare (2)\" }).getAttribute(\"href\")).toBe(\"/compare?ids=a,b\")); expect(box(\"a\").checked).toBe(true); expect(box(\"c\").checked).toBe(false); expect(box(\"e\").disabled).toBe(true);\n  });\n  it(\"from a phone to a tablet (turned sideways past 768 px): 4 can be ticked again\", async () => { screenIs(true); await open(); tick(\"a\", \"b\"); expect(box(\"c\").disabled).toBe(true); turn(false); await waitFor(() => expect(box(\"c\").disabled).toBe(false)); tick(\"c\", \"d\"); expect(screen.getByRole(\"link\", { name: \"Compare (4)\" })).toBeInTheDocument(); });\n});",
"new": "  it(\"only 2 parts can be ticked: the others are disabled, a ticked one can be unticked, the hint says 2 at a time, the link compares the 2\", async () => {\n    screenIs(true); await open(); await waitFor(() => expect(screen.getByText(\"Pick 2 parts to compare. On a phone or an upright tablet, 2 at a time.\")).toBeInTheDocument()); expect(screen.queryByText(\"Pick 2 to 4 parts to compare.\")).not.toBeInTheDocument();\n    tick(\"a\", \"b\"); for (const id of [\"c\", \"d\", \"e\"]) expect(box(id).disabled, id).toBe(true); expect(box(\"a\").disabled).toBe(false);\n    expect(screen.getByRole(\"link\", { name: \"Compare (2)\" }).getAttribute(\"href\")).toBe(\"/compare?ids=a,b\"); tick(\"a\"); expect(box(\"c\").disabled).toBe(false); tick(\"c\"); expect(screen.getByRole(\"link\", { name: \"Compare (2)\" }).getAttribute(\"href\")).toBe(\"/compare?ids=b,c\");\n  });\n  it(\"one ticked part is not enough to compare (the need-two message), on a phone too\", async () => { screenIs(true); await open(); tick(\"a\"); expect(screen.getByText(\"Pick at least 2 parts to compare.\")).toBeInTheDocument(); expect(screen.queryByRole(\"link\", { name: /^Compare \\(/ })).not.toBeInTheDocument(); });\n  it(\"the Arabic hint for a phone\", async () => { screenIs(true); await open(\"ar\"); await waitFor(() => expect(screen.getByText(\"اختر قطعتين للمقارنة. على الهاتف أو الجهاز اللوحي العمودي تُقارَن قطعتان في المرة الواحدة.\")).toBeInTheDocument()); });\n});\ndescribe(\"when the screen is turned or resized\", () => {\n  it(\"from a computer-size screen with 4 ticked to a phone-size one: only the first 2 stay ticked, and the link follows\", async () => {\n    await open(); tick(\"a\", \"b\", \"c\", \"d\"); turn(true); await waitFor(() => expect(screen.getByRole(\"link\", { name: \"Compare (2)\" }).getAttribute(\"href\")).toBe(\"/compare?ids=a,b\")); expect(box(\"a\").checked).toBe(true); expect(box(\"c\").checked).toBe(false); expect(box(\"e\").disabled).toBe(true);\n  });\n  it(\"from a phone to a tablet (turned sideways past 1024 px): 4 can be ticked again\", async () => { screenIs(true); await open(); tick(\"a\", \"b\"); expect(box(\"c\").disabled).toBe(true); turn(false); await waitFor(() => expect(box(\"c\").disabled).toBe(false)); tick(\"c\", \"d\"); expect(screen.getByRole(\"link\", { name: \"Compare (4)\" })).toBeInTheDocument(); });\n});"
}
]
},
{
"path": "apps/web-storefront/app/compareSquare.test.tsx",
"edits": [
{
"old": "  it(\"the photo and the name are centered in their column, other rows keep their start alignment\", async () => { const { container } = await show(\"a,b\"); for (const th of container.querySelectorAll(\"thead th\")) { expect(th.className).toContain(\"text-center\"); expect(th.querySelector(\"span.relative\")!.className).toContain(\"mx-auto\"); } for (const td of container.querySelectorAll(\"tbody td\")) expect(td.className).not.toContain(\"text-center\"); });\n  it(\"ON A PHONE only the first 2 parts show: the 3rd and 4th columns are hidden below 768 px (max-md:hidden) in the header AND in every row; the first two never are\", async () => {\n    const { container } = await show(\"a,b,c,d\"); const heads = [...container.querySelectorAll(\"thead th\")]; expect(heads.map((h) => h.className.includes(\"max-md:hidden\"))).toEqual([false, false, true, true]);\n    for (const tr of container.querySelectorAll(\"tbody tr\")) expect([...tr.querySelectorAll(\"td\")].map((d) => d.className.includes(\"max-md:hidden\")), tr.textContent).toEqual([false, false, true, true]);\n  });\n  it(\"with 2 parts nothing is hidden and there is no note; with 3 or 4 a note says 2 of N are shown (phone only)\", async () => {\n    let v = await show(\"a,b\"); expect(v.container.querySelector('[data-testid=\"compare-phone-note\"]')).toBeNull(); expect(v.container.querySelectorAll(\".max-md\\\\:hidden\")).toHaveLength(0); v.unmount();\n    v = await show(\"a,b,c\"); const note = v.container.querySelector('[data-testid=\"compare-phone-note\"]')!; expect(note.textContent).toBe(\"Showing 2 of 3 parts. Open this page on a tablet or a computer to compare them all.\"); expect(note.className).toContain(\"md:hidden\"); v.unmount();\n    v = await show(\"a,b,c,d,e\"); expect(v.container.querySelector('[data-testid=\"compare-phone-note\"]')!.textContent).toContain(\"2 of 4\"); v.unmount();",
"new": "  it(\"the photo and the name are centered in their column, other rows keep their start alignment\", async () => { const { container } = await show(\"a,b\"); for (const th of container.querySelectorAll(\"thead th\")) { expect(th.className).toContain(\"text-center\"); expect(th.querySelector(\"span.relative\")!.className).toContain(\"mx-auto\"); } for (const td of container.querySelectorAll(\"tbody td\")) expect(td.className).not.toContain(\"text-center\"); });\n  it(\"ON A PHONE OR AN UPRIGHT TABLET (patch-tablet-tidy) only the first 2 parts show: the 3rd and 4th columns are hidden below 1024 px (max-lg:hidden) in the header AND in every row; the first two never are\", async () => {\n    const { container } = await show(\"a,b,c,d\"); const heads = [...container.querySelectorAll(\"thead th\")]; expect(heads.map((h) => h.className.includes(\"max-lg:hidden\"))).toEqual([false, false, true, true]);\n    for (const tr of container.querySelectorAll(\"tbody tr\")) expect([...tr.querySelectorAll(\"td\")].map((d) => d.className.includes(\"max-lg:hidden\")), tr.textContent).toEqual([false, false, true, true]);\n  });\n  it(\"with 2 parts nothing is hidden and there is no note; with 3 or 4 a note says 2 of N are shown (phone only)\", async () => {\n    let v = await show(\"a,b\"); expect(v.container.querySelector('[data-testid=\"compare-phone-note\"]')).toBeNull(); expect(v.container.querySelectorAll(\".max-lg\\\\:hidden\")).toHaveLength(0); v.unmount();\n    v = await show(\"a,b,c\"); const note = v.container.querySelector('[data-testid=\"compare-phone-note\"]')!; expect(note.textContent).toBe(\"Showing 2 of 3 parts. Turn your tablet sideways or open this page on a computer to compare them all.\"); expect(note.className).toContain(\"lg:hidden\"); v.unmount();\n    v = await show(\"a,b,c,d,e\"); expect(v.container.querySelector('[data-testid=\"compare-phone-note\"]')!.textContent).toContain(\"2 of 4\"); v.unmount();"
}
]
},
{
"path": "apps/web-storefront/app/checkout/page.tsx",
"edits": [
{
"old": "  return (\n    <form onSubmit={place} noValidate className=\"mx-auto max-w-6xl px-4 py-10 sm:px-8\">\n      {/* Back to the basket (to change what is in it, or what is ticked): above the title, and again under Place order. */}\n      <Link href=\"/cart\" data-testid=\"back-to-cart-top\" className=\"mb-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#e6edf2] pe-3 ps-1.5 text-sm font-bold text-navy hover:bg-[#d8e3ea]\"><svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.4\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"rtl:rotate-180\"><path d=\"M15 6l-6 6 6 6\" /></svg>{t(\"back_to_cart\")}</Link>\n      <h1 className=\"mb-6 text-3xl font-bold tracking-tight text-navy\">{t(\"checkout\")}</h1>\n      <div className=\"grid items-start gap-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8\">{/* patch-checkout-ipad-mini: two columns from 768 px (iPad mini), as on a normal iPad */}",
"new": "  return (\n    <form onSubmit={place} noValidate className=\"mx-auto max-w-6xl px-4 py-10 sm:px-8 md:max-lg:pt-2\">{/* patch-tablet-tidy: on a tablet held upright, the top as tight as the basket */}\n      {/* Back to the basket (to change what is in it, or what is ticked): above the title, and again under Place order. */}\n      <Link href=\"/cart\" data-testid=\"back-to-cart-top\" className=\"mb-3 md:max-lg:hidden inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#e6edf2] pe-3 ps-1.5 text-sm font-bold text-navy hover:bg-[#d8e3ea]\"><svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2.4\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"rtl:rotate-180\"><path d=\"M15 6l-6 6 6 6\" /></svg>{t(\"back_to_cart\")}</Link>\n      <h1 className=\"mb-6 text-3xl font-bold tracking-tight text-navy md:max-lg:mb-2\">{t(\"checkout\")}</h1>{/* patch-tablet-tidy: no top \"Back to cart\" on a tablet held upright (it is under Place order) */}\n      <div className=\"grid items-start gap-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8\">{/* patch-checkout-ipad-mini: two columns from 768 px (iPad mini), as on a normal iPad */}"
}
]
},
{
"path": "apps/web-storefront/app/compare/page.tsx",
"edits": [
{
"old": "        <CompareTopActions />\n        {found.length > COMPARE_MAX_PHONE && <p data-testid=\"compare-phone-note\" className=\"mb-3 text-sm text-muted md:hidden\">{t(lang, \"compare_phone_note\", { total: found.length })}</p>}\n        <div className=\"overflow-x-auto rounded-[16px] border border-line bg-white\">\n          <table className=\"w-full table-fixed border-collapse text-start\">\n            <thead>\n              <tr>\n                <td className=\"w-28 bg-[#f7f9fb] md:w-40\" />\n                {found.map((p, i) => (\n                  <th key={p.id} scope=\"col\" className={`border-s border-line p-3 text-center align-top md:p-4 ${i >= COMPARE_MAX_PHONE ? \"max-md:hidden\" : \"\"}`}>\n                    <Link href={`/products/${p.id}`} className=\"block\">",
"new": "        <CompareTopActions />\n        {found.length > COMPARE_MAX_PHONE && <p data-testid=\"compare-phone-note\" className=\"mb-3 text-sm text-muted lg:hidden\">{t(lang, \"compare_phone_note\", { total: found.length })}</p>}\n        <div className=\"overflow-x-auto rounded-[16px] border border-line bg-white\">\n          <table className=\"w-full table-fixed border-collapse text-start\">\n            <thead>\n              <tr>\n                <td className=\"w-28 bg-[#f7f9fb] md:w-40\" />\n                {found.map((p, i) => (\n                  <th key={p.id} scope=\"col\" className={`border-s border-line p-3 text-center align-top md:p-4 ${i >= COMPARE_MAX_PHONE ? \"max-lg:hidden\" : \"\"}`}>{/* patch-tablet-tidy: 2 columns below 1024 px */}\n                    <Link href={`/products/${p.id}`} className=\"block\">"
},
{
"old": "                  <th scope=\"row\" className=\"bg-[#f7f9fb] p-3 text-start text-[11.5px] font-extrabold uppercase tracking-[.12em] text-[#8a6100] rtl:tracking-normal md:p-4\">{label}</th>\n                  {found.map((p, i) => <td key={p.id} className={`border-s border-line p-3 text-[15px] md:p-4 ${best?.has(p.id) ? \"bg-[#fffaeb]\" : \"\"} ${i >= COMPARE_MAX_PHONE ? \"max-md:hidden\" : \"\"}`}>{cell(p)}{best?.has(p.id) && <span data-testid=\"compare-best\" className=\"ms-2 inline-block rounded-full bg-signal px-2 py-0.5 align-middle text-[10.5px] font-extrabold text-navy\">{tag}</span>}</td>)}\n                </tr>",
"new": "                  <th scope=\"row\" className=\"bg-[#f7f9fb] p-3 text-start text-[11.5px] font-extrabold uppercase tracking-[.12em] text-[#8a6100] rtl:tracking-normal md:p-4\">{label}</th>\n                  {found.map((p, i) => <td key={p.id} className={`border-s border-line p-3 text-[15px] md:p-4 ${best?.has(p.id) ? \"bg-[#fffaeb]\" : \"\"} ${i >= COMPARE_MAX_PHONE ? \"max-lg:hidden\" : \"\"}`}>{cell(p)}{best?.has(p.id) && <span data-testid=\"compare-best\" className=\"ms-2 inline-block rounded-full bg-signal px-2 py-0.5 align-middle text-[10.5px] font-extrabold text-navy\">{tag}</span>}</td>)}\n                </tr>"
}
]
},
{
"path": "apps/web-storefront/lib/compare.ts",
"edits": [
{
"old": "export const COMPARE_MAX = 4;\n/** On a phone (a screen under PHONE_MAX_WIDTH px wide) only 2 parts are compared; the comparison table is not wide enough for more. */\nexport const COMPARE_MAX_PHONE = 2;\nexport const PHONE_MAX_WIDTH = 767;\n",
"new": "export const COMPARE_MAX = 4;\n/** On a phone or a tablet held upright (a screen under 1024 px wide, PHONE_MAX_WIDTH and below) only 2 parts are compared; the comparison table is not\n * wide enough for more (patch-tablet-tidy: was phones only, under 768 px). */\nexport const COMPARE_MAX_PHONE = 2;\nexport const PHONE_MAX_WIDTH = 1023;\n"
}
]
},
{
"path": "apps/web-storefront/lib/compareHelpers.test.ts",
"edits": [
{
"old": "\n// Compare: 4 parts on a tablet or a computer, 2 on a phone (a screen under 768 px wide).\ndescribe(\"the limits\", () => {\n  it(\"4 on a computer or tablet, 2 on a phone, never below 2 to compare; a phone is a screen under 768 px (Tailwind's md)\", () => { expect(COMPARE_MAX).toBe(4); expect(COMPARE_MAX_PHONE).toBe(2); expect(COMPARE_MIN).toBe(2); expect(PHONE_MAX_WIDTH).toBe(767); expect(COMPARE_MAX_PHONE).toBeGreaterThanOrEqual(COMPARE_MIN); expect(COMPARE_MAX_PHONE).toBeLessThan(COMPARE_MAX); });\n});",
"new": "\n// Compare: 4 parts on a tablet or a computer, 2 on a phone or an upright tablet (a screen under 1024 px wide; patch-tablet-tidy).\ndescribe(\"the limits\", () => {\n  it(\"4 on a computer or tablet, 2 on a phone, never below 2 to compare; a phone or an upright tablet is a screen under 1024 px (Tailwind's lg)\", () => { expect(COMPARE_MAX).toBe(4); expect(COMPARE_MAX_PHONE).toBe(2); expect(COMPARE_MIN).toBe(2); expect(PHONE_MAX_WIDTH).toBe(1023); expect(COMPARE_MAX_PHONE).toBeGreaterThanOrEqual(COMPARE_MIN); expect(COMPARE_MAX_PHONE).toBeLessThan(COMPARE_MAX); });\n});"
}
]
},
{
"path": "apps/web-storefront/lib/brandName.test.ts",
"edits": [
{
"old": "  it(\"the English sentences still say Leap\", () => { expect(t(\"en\", \"support_title\")).toBe(\"Leap Support\"); });\n  it(\"every new key exists in both languages\", () => { for (const k of [\"brand_lead\", \"brand_rest\", \"compare_pick_hint_phone\", \"compare_phone_note\"] as const) { expect(t(\"en\", k).length, k).toBeGreaterThan(0); expect(t(\"ar\", k).length, k).toBeGreaterThan(0); } expect(t(\"en\", \"compare_phone_note\", { total: 4 })).toBe(\"Showing 2 of 4 parts. Open this page on a tablet or a computer to compare them all.\"); expect(t(\"ar\", \"compare_phone_note\", { total: 3 })).toContain(\"3\"); });\n});",
"new": "  it(\"the English sentences still say Leap\", () => { expect(t(\"en\", \"support_title\")).toBe(\"Leap Support\"); });\n  it(\"every new key exists in both languages\", () => { for (const k of [\"brand_lead\", \"brand_rest\", \"compare_pick_hint_phone\", \"compare_phone_note\"] as const) { expect(t(\"en\", k).length, k).toBeGreaterThan(0); expect(t(\"ar\", k).length, k).toBeGreaterThan(0); } expect(t(\"en\", \"compare_phone_note\", { total: 4 })).toBe(\"Showing 2 of 4 parts. Turn your tablet sideways or open this page on a computer to compare them all.\"); /* patch-tablet-tidy */ expect(t(\"ar\", \"compare_phone_note\", { total: 3 })).toContain(\"3\"); });\n});"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  compare_pick_hint: \"Pick 2 to 4 parts to compare.\",\n  compare_pick_hint_phone: \"Pick 2 parts to compare. On a phone, 2 at a time.\",\n  compare_phone_note: \"Showing 2 of {total} parts. Open this page on a tablet or a computer to compare them all.\",\n  compare_need_two: \"Pick at least 2 parts to compare.\",",
"new": "  compare_pick_hint: \"Pick 2 to 4 parts to compare.\",\n  compare_pick_hint_phone: \"Pick 2 parts to compare. On a phone or an upright tablet, 2 at a time.\",      // patch-tablet-tidy\n  compare_phone_note: \"Showing 2 of {total} parts. Turn your tablet sideways or open this page on a computer to compare them all.\",\n  compare_need_two: \"Pick at least 2 parts to compare.\","
},
{
"old": "  compare_pick_hint: \"اختر من 2 إلى 4 قطع للمقارنة.\",\n  compare_pick_hint_phone: \"اختر قطعتين للمقارنة. على الهاتف تُقارَن قطعتان في المرة الواحدة.\",\n  compare_phone_note: \"تُعرض قطعتان من أصل {total} قطع. افتح هذه الصفحة على جهاز لوحي أو حاسوب لمقارنة جميع القطع.\",\n  compare_need_two: \"اختر قطعتين على الأقل للمقارنة.\",",
"new": "  compare_pick_hint: \"اختر من 2 إلى 4 قطع للمقارنة.\",\n  compare_pick_hint_phone: \"اختر قطعتين للمقارنة. على الهاتف أو الجهاز اللوحي العمودي تُقارَن قطعتان في المرة الواحدة.\",      // patch-tablet-tidy\n  compare_phone_note: \"تُعرض قطعتان من أصل {total} قطع. أدِر جهازك اللوحي أفقياً أو افتح هذه الصفحة على حاسوب لمقارنة جميع القطع.\",\n  compare_need_two: \"اختر قطعتين على الأقل للمقارنة.\","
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
