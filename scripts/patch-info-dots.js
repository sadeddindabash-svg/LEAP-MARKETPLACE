#!/usr/bin/env node
/* patch-info-dots
 *   A title's description is behind a small "i" at the end of the title (tap or click to read it; tap anywhere else to close):
 *   website account pages (every page of the menu), About you, Check your address in English, sign in / sign up, the checkout's
 *   payment method (the Amazon card note; TEST MODE stays visible); admin dashboard page headers (as the supplier portal already does);
 *   the app's sign in / sign up, About you, the English address, the payment method and Referrals.
 *   Not changed: counts and states ("Loading…"), warnings, errors and hints under a form field.
 *   My tier: the same navy header as the other account pages (icon in a white circle with a gold ring, title, "i").
 *   The end of a product list: nothing written (was "That's all N parts.").
 *   Needs patch-ship-together and patch-checkout-summary-fit first. Website and admin: push and deploy; app: a new build.
 *   node scripts/patch-info-dots.js --write
 */
const DONE = 'Then push, deploy, and build the app.';
const M = "patch-info-dots";
const FILES = [
{
"path": "apps/web-storefront/components/AuthCard.tsx",
"edits": [
{
"old": "import type { ReactNode } from \"react\";\n\n/** The frame of the sign-in pages: a centred card with a title and a line under it. */\nexport default function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {\n  return (\n    <div className=\"mx-auto max-w-md px-4 py-12 sm:px-8\">\n      <div className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-7\">\n        <h1 className=\"text-3xl font-bold tracking-tight text-navy\">{title}</h1>\n        {subtitle && <p className=\"mb-5 mt-2 text-muted\">{subtitle}</p>}",
"new": "import type { ReactNode } from \"react\";\nimport InfoDot from \"@/components/InfoDot\";\n\n/** The frame of the sign-in pages: a centred card with a title and a line under it (an instruction), or an \"i\" (patch-info-dots: a description). */\nexport default function AuthCard({ title, subtitle, info, children }: { title: string; subtitle?: string; info?: string; children: ReactNode }) {\n  return (\n    <div className=\"mx-auto max-w-md px-4 py-12 sm:px-8\">\n      <div className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-7\">\n        <div className={`flex items-center${subtitle ? \"\" : \" mb-5\"}`}><h1 className=\"text-3xl font-bold tracking-tight text-navy\">{title}</h1>{info && <InfoDot text={info} label=\"More information\" />}</div>\n        {subtitle && <p className=\"mb-5 mt-2 text-muted\">{subtitle}</p>}"
}
]
},
{
"path": "apps/web-storefront/components/AccountShell.tsx",
"edits": [
{
"old": "import type { ReactNode } from \"react\";\nimport { usePathname } from \"next/navigation\";",
"new": "import type { ReactNode } from \"react\";\nimport InfoDot from \"@/components/InfoDot\";      // patch-info-dots\nimport { usePathname } from \"next/navigation\";"
},
{
"old": "        )}\n        {item && item[0] !== TIER && (\n          <div className=\"px-4 pt-3 sm:px-8 md:pt-10\">\n            <header data-testid=\"account-page-header\" className={`relative flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-[16px] bg-gradient-to-br from-navy to-[#173f57] px-6 py-5 text-white max-md:flex-nowrap max-md:gap-x-3 max-md:rounded-[14px] max-md:px-3.5 max-md:py-2 sm:px-7${item[0] === \"/garage\" ? \" max-xl:flex-nowrap max-xl:gap-x-3 max-xl:rounded-[14px] max-xl:px-3.5! max-xl:py-2!\" : \"\"}`}>\n              <span aria-hidden=\"true\" className={`grid size-14 flex-none place-items-center rounded-full bg-white text-navy ring-4 ring-signal max-md:size-8 max-md:ring-[3px] [&>svg]:max-md:size-4${item[0] === \"/garage\" ? \" max-xl:size-8 max-xl:ring-[3px] [&>svg]:max-xl:size-4\" : \"\"}`}><Icon href={item[0]} size={26} /></span>\n              <div className=\"min-w-0 flex-1\">\n                <h1 className={`text-[26px] font-extrabold leading-tight tracking-tight text-white max-md:text-[18px]${item[0] === \"/garage\" ? \" max-xl:text-[18px]\" : \"\"}`}>{t(item[1])}</h1>\n                <p className={`mt-1 text-[15px] font-semibold text-signal max-md:hidden${item[0] === \"/garage\" ? \" max-xl:hidden\" : \"\"}`}>{t(item[2])}</p>\n              </div>\n              {/* My garage: how many of its places are used, at the end of the title box */}\n              {item[0] === \"/garage\" && <GarageMeter />}\n              {/* a page can put its own buttons here (Compare parts: add from the wishlist, share) */}\n              <div id=\"account-header-actions\" className=\"flex flex-wrap items-center gap-2 empty:hidden\" />\n              {menuButton}\n            </header>\n          </div>\n        )}\n        {item && item[0] === TIER && (\n          <div className=\"px-4 pt-3 sm:px-8 md:pt-10\">\n            <header data-testid=\"account-page-header\" className=\"relative flex flex-wrap items-center gap-x-6 gap-y-3 overflow-hidden rounded-[16px] border border-line bg-white px-6 py-5 max-md:flex-nowrap max-md:rounded-[14px] max-md:px-4 max-md:py-2.5 sm:px-7\">\n              <span aria-hidden=\"true\" className=\"absolute inset-y-4 start-0 w-1 rounded-full bg-signal\" />\n              <div className=\"min-w-0 flex-1\">\n                <h1 className=\"text-3xl font-bold tracking-tight text-navy max-md:text-[18px]\">{t(item[1])}</h1>\n                <p className=\"mt-1.5 text-[15px] text-muted max-md:hidden\">{t(item[2])}</p>\n              </div>\n              {/* patch-storefront-typecheck-2: no garage meter here (this box is only for the tier page) */}\n              {menuButton}",
"new": "        )}\n        {item && (      /* patch-info-dots: My tier has the same header as every other page of the menu */\n          <div className=\"px-4 pt-3 sm:px-8 md:pt-10\">\n            <header data-testid=\"account-page-header\" className={`relative flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-[16px] bg-gradient-to-br from-navy to-[#173f57] px-6 py-5 text-white max-md:flex-nowrap max-md:gap-x-3 max-md:rounded-[14px] max-md:px-3.5 max-md:py-2 sm:px-7${item[0] === \"/garage\" ? \" max-xl:flex-nowrap max-xl:gap-x-3 max-xl:rounded-[14px] max-xl:px-3.5! max-xl:py-2!\" : \"\"}`}>\n              <span aria-hidden=\"true\" className={`grid size-14 flex-none place-items-center rounded-full bg-white text-navy ring-4 ring-signal max-md:size-8 max-md:ring-[3px] [&>svg]:max-md:size-4${item[0] === \"/garage\" ? \" max-xl:size-8 max-xl:ring-[3px] [&>svg]:max-xl:size-4\" : \"\"}`}><Icon href={item[0]} size={26} /></span>\n              <div className=\"min-w-0 flex-1\">\n                {/* patch-info-dots: the short line is behind the \"i\" at the end of the title */}\n                <div className=\"flex items-center\"><h1 className={`text-[26px] font-extrabold leading-tight tracking-tight text-white max-md:text-[18px]${item[0] === \"/garage\" ? \" max-xl:text-[18px]\" : \"\"}`}>{t(item[1])}</h1><InfoDot text={t(item[2])} tone=\"onNavy\" label={t(\"more_info\")} /></div>\n              </div>\n              {/* My garage: how many of its places are used, at the end of the title box */}\n              {item[0] === \"/garage\" && <GarageMeter />}\n              {/* a page can put its own buttons here (Compare parts: add from the wishlist, share) */}\n              <div id=\"account-header-actions\" className=\"flex flex-wrap items-center gap-2 empty:hidden\" />\n              {menuButton}"
}
]
},
{
"path": "apps/web-storefront/components/AboutYouCard.tsx",
"edits": [
{
"old": "import { useT } from \"@/components/LangProvider\";\n",
"new": "import { useT } from \"@/components/LangProvider\";\nimport InfoDot from \"@/components/InfoDot\";      // patch-info-dots\n"
},
{
"old": "    <section data-testid=\"about-you\" aria-labelledby=\"about-you-h\" className=\"rounded-[14px] border border-line bg-white p-5 sm:p-6\">\n      <h2 id=\"about-you-h\" className=\"text-lg font-bold text-navy\">{t(\"about_you_title\")}</h2>\n      <p className=\"mb-4 mt-1 text-sm text-muted\">{t(\"about_you_text\")}</p>\n      <div className=\"grid gap-4 sm:grid-cols-2\">",
"new": "    <section data-testid=\"about-you\" aria-labelledby=\"about-you-h\" className=\"rounded-[14px] border border-line bg-white p-5 sm:p-6\">\n      <div className=\"mb-4 flex items-center\"><h2 id=\"about-you-h\" className=\"text-lg font-bold text-navy\">{t(\"about_you_title\")}</h2><InfoDot text={t(\"about_you_text\")} tone=\"gold\" label={t(\"more_info\")} /></div>{/* patch-info-dots */}\n      <div className=\"grid gap-4 sm:grid-cols-2\">"
}
]
},
{
"path": "apps/web-storefront/components/AccountShell.test.tsx",
"edits": [
{
"old": "    expect(head.querySelector(\"h1\")!.textContent).toBe(\"Orders & returns\");\n    expect(head.querySelector(\"p\")!.textContent).toBe(\"Track your orders, see what you spent and start a return.\");\n    expect(document.querySelector(\"style\")!.textContent).toContain(\".account-body h1, .account-body [data-page-lead] { display: none !important; }\");\n    v.unmount();\n    m.path.current = \"/ar/account/two-factor\"; show(\"ar\");\n    expect(screen.getByTestId(\"account-page-header\").querySelector(\"h1\")!.textContent).toBe(\"المصادقة الثنائية\");\n    expect(screen.getByTestId(\"account-page-header\").querySelector(\"p\")!.textContent).toBe(\"أضف خطوة ثانية عند تسجيل الدخول لحماية حسابك.\");\n  });\n  it(\"Contact us uses its own line; a page inside one (an order) keeps its own title, with no box\", () => {\n    m.path.current = \"/contact\"; const v = show();\n    expect(screen.getByTestId(\"account-page-header\").querySelector(\"p\")!.textContent).toBe(\"Choose how you would like to reach us.\");\n    v.unmount();",
"new": "    expect(head.querySelector(\"h1\")!.textContent).toBe(\"Orders & returns\");\n    expect(head.querySelector(\"[data-testid=info-dot-text]\")!.textContent).toBe(\"Track your orders, see what you spent and start a return.\");\n    expect(document.querySelector(\"style\")!.textContent).toContain(\".account-body h1, .account-body [data-page-lead] { display: none !important; }\");\n    v.unmount();\n    m.path.current = \"/ar/account/two-factor\"; show(\"ar\");\n    expect(screen.getByTestId(\"account-page-header\").querySelector(\"h1\")!.textContent).toBe(\"المصادقة الثنائية\");\n    expect(screen.getByTestId(\"account-page-header\").querySelector(\"[data-testid=info-dot-text]\")!.textContent).toBe(\"أضف خطوة ثانية عند تسجيل الدخول لحماية حسابك.\");\n  });\n  it(\"Contact us uses its own line; a page inside one (an order) keeps its own title, with no box\", () => {\n    m.path.current = \"/contact\"; const v = show();\n    expect(screen.getByTestId(\"account-page-header\").querySelector(\"[data-testid=info-dot-text]\")!.textContent).toBe(\"Choose how you would like to reach us.\");\n    v.unmount();"
},
{
"old": "    for (const c of [\"bg-gradient-to-br\", \"from-navy\", \"text-white\"]) expect(head.className.split(\" \"), c).toContain(c);\n    expect(head.querySelector(\"p\")!.className).toContain(\"text-signal\");\n    expect(head.querySelector(\"span.ring-signal svg\")).not.toBeNull();",
"new": "    for (const c of [\"bg-gradient-to-br\", \"from-navy\", \"text-white\"]) expect(head.className.split(\" \"), c).toContain(c);\n    expect(head.querySelector(\"[data-testid=info-dot]\")!.className).toContain(\"text-signal\");      // patch-info-dots: the line is behind a gold \"i\"\n    expect(head.querySelector(\"span.ring-signal svg\")).not.toBeNull();"
},
{
"old": "      const head = screen.getByTestId(\"account-page-header\");\n      expect(head.querySelector(\"h1\")!.textContent).toBe(title); expect(head.querySelector(\"p\")!.textContent).toBe(line); expect(head.className).toContain(\"from-navy\");\n      expect(screen.getByRole(\"link\", { name: \"Contact us\" }).getAttribute(\"aria-current\")).toBe(\"true\");",
"new": "      const head = screen.getByTestId(\"account-page-header\");\n      expect(head.querySelector(\"h1\")!.textContent).toBe(title); expect(head.querySelector(\"[data-testid=info-dot-text]\")!.textContent).toBe(line); expect(head.className).toContain(\"from-navy\");\n      expect(screen.getByRole(\"link\", { name: \"Contact us\" }).getAttribute(\"aria-current\")).toBe(\"true\");"
},
{
"old": "  });\n  it(\"My tier keeps its white box and is not restyled\", () => {\n    m.path.current = \"/account/loyalty\"; show();\n    const head = screen.getByTestId(\"account-page-header\");\n    expect(head.className).toContain(\"bg-white\"); expect(head.className).not.toContain(\"from-navy\");\n    expect(screen.getByText(\"the page\").parentElement!.parentElement!.className).not.toContain(\"account-themed\");",
"new": "  });\n  it(\"My tier has the same navy header as the other pages (patch-info-dots); its page itself is not restyled\", () => {\n    m.path.current = \"/account/loyalty\"; show();\n    const head = screen.getByTestId(\"account-page-header\");\n    expect(head.className).toContain(\"from-navy\"); expect(head.querySelector(\".ring-signal\")).not.toBeNull();\n    expect(screen.getByText(\"the page\").parentElement!.parentElement!.className).not.toContain(\"account-themed\");"
}
]
},
{
"path": "apps/web-storefront/components/InfoDot.tsx",
"create": "\"use client\";\n// patch-info-dots: a title's description is behind a small \"i\" at the end of the title: click (or tap) to open it in a small box under\n// the title; click again, anywhere else, or press Esc to close. The text stays in the page for screen readers (aria-describedby).\nimport { useEffect, useId, useRef, useState } from \"react\";\n\nexport default function InfoDot({ text, label = \"More information\", tone = \"muted\", className = \"\" }: { text: string; label?: string; tone?: \"muted\" | \"onNavy\" | \"gold\"; className?: string }) {\n  const [open, setOpen] = useState(false);\n  const id = useId();\n  const ref = useRef<HTMLSpanElement | null>(null);\n  useEffect(() => {\n    if (!open) return;\n    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };\n    const esc = (e: KeyboardEvent) => { if (e.key === \"Escape\") setOpen(false); };\n    document.addEventListener(\"mousedown\", away);\n    document.addEventListener(\"keydown\", esc);\n    return () => { document.removeEventListener(\"mousedown\", away); document.removeEventListener(\"keydown\", esc); };\n  }, [open]);\n  if (!text) return null;\n  const colour = tone === \"onNavy\" ? \"border-signal text-signal\" : tone === \"gold\" ? \"border-[#8a6a00] text-[#8a6a00]\" : \"border-muted text-muted\";\n  return (\n    <span ref={ref} className={`relative inline-flex align-middle ${className}`}>\n      <button type=\"button\" data-testid=\"info-dot\" aria-label={label} aria-expanded={open} aria-describedby={id} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); }}\n        className={`ms-2 grid size-5 flex-none place-items-center rounded-full border-[1.6px] text-[12px] font-extrabold not-italic leading-none opacity-90 hover:opacity-100 ${colour}`}>\n        <span className=\"italic\" style={{ fontFamily: \"Georgia, serif\" }}>i</span>\n      </button>\n      <span id={id} role=\"note\" data-testid=\"info-dot-text\" hidden={!open}\n        className=\"absolute start-0 top-full z-30 mt-2 w-max max-w-[min(340px,80vw)] rounded-[10px] border border-line bg-white px-3 py-2 text-start text-[13px] font-medium normal-case leading-snug tracking-normal text-ink shadow-[0_10px_24px_-12px_rgba(0,0,0,.45)]\">\n        {text}\n      </span>\n    </span>\n  );\n}\n"
},
{
"path": "apps/web-storefront/components/EnglishAddressCard.tsx",
"edits": [
{
"old": "import { useT } from \"./LangProvider\";\n",
"new": "import { useT } from \"./LangProvider\";\nimport InfoDot from \"@/components/InfoDot\";      // patch-info-dots\n"
},
{
"old": "    <section className=\"rounded-[14px] border border-[#f0d9a0] bg-[#fff8e5] p-5\" aria-labelledby=\"en-addr\">\n      <h2 id=\"en-addr\" className=\"text-lg font-bold\">{t(\"check_address_english\")}</h2>\n      <p className=\"mb-3 mt-1 text-sm text-muted\">{t(\"english_address_intro\")}</p>\n      {editing ? (",
"new": "    <section className=\"rounded-[14px] border border-[#f0d9a0] bg-[#fff8e5] p-5\" aria-labelledby=\"en-addr\">\n      <div className=\"mb-3 flex items-center\"><h2 id=\"en-addr\" className=\"text-lg font-bold\">{t(\"check_address_english\")}</h2><InfoDot text={t(\"english_address_intro\")} label={t(\"more_info\")} /></div>{/* patch-info-dots */}\n      {editing ? ("
}
]
},
{
"path": "apps/web-storefront/components/InfiniteProductGrid.test.tsx",
"edits": [
{
"old": "    expect(view.listening()).toBe(0);                                             // nothing is watching any more\n    expect(screen.getByText(\"That's all 50 parts.\")).toBeInTheDocument();\n  });",
"new": "    expect(view.listening()).toBe(0);                                             // nothing is watching any more\n    expect(screen.queryByText(/That's all/)).not.toBeInTheDocument();      // patch-info-dots: nothing written at the end\n  });"
}
]
},
{
"path": "apps/web-storefront/components/InfiniteProductGrid.tsx",
"edits": [
{
"old": "      {capped && !done && seeAllHref && <p className=\"py-8 text-center\"><Link href={seeAllHref} className=\"font-bold text-navy underline underline-offset-4\">{t(\"grid_see_all\")}</Link></p>}\n      {done && items.length > pageSize && <p className=\"py-8 text-center text-muted\">{t(\"grid_end\", { n: total ?? received })}</p>}\n    </div>",
"new": "      {capped && !done && seeAllHref && <p className=\"py-8 text-center\"><Link href={seeAllHref} className=\"font-bold text-navy underline underline-offset-4\">{t(\"grid_see_all\")}</Link></p>}\n      {/* patch-info-dots: nothing written at the end of the list (was \"That's all N parts.\") */}\n      {done && items.length > pageSize && <div aria-hidden=\"true\" className=\"py-8\" />}\n    </div>"
}
]
},
{
"path": "apps/web-storefront/app/checkout/page.tsx",
"edits": [
{
"old": "import type { DictKey } from \"@/lib/i18n\";\n",
"new": "import type { DictKey } from \"@/lib/i18n\";\nimport InfoDot from \"@/components/InfoDot\";      // patch-info-dots\n"
},
{
"old": "          <section className={card} aria-labelledby=\"co-pay\">\n            <h2 id=\"co-pay\" className=\"mb-3 text-xl font-bold\">{t(\"payment_method\")}</h2>\n            {!country ? null : methods === null ? (",
"new": "          <section className={card} aria-labelledby=\"co-pay\">\n            <div className=\"mb-3 flex items-center\"><h2 id=\"co-pay\" className=\"text-xl font-bold\">{t(\"payment_method\")}</h2>{cardChosen && <InfoDot text={`🔒 ${t(\"card_pay_note\", { amount: `USD ${Number(summary?.total ?? 0).toFixed(2)}` })}`} label={t(\"more_info\")} />}</div>{/* patch-info-dots */}\n            {!country ? null : methods === null ? ("
},
{
"old": "                {methods?.find((m) => m.id === payment)?.cardTest && <span className=\"w-fit rounded-full bg-[#fdf1d6] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-[#7a4e00]\">{t(\"card_test_mode\")}</span>}\n                <p className=\"rounded-[10px] bg-[#f4f8fb] px-3 py-2 text-sm text-ink\">🔒 {t(\"card_pay_note\", { amount: `USD ${Number(summary?.total ?? 0).toFixed(2)}` })}</p>\n              </div>",
"new": "                {methods?.find((m) => m.id === payment)?.cardTest && <span className=\"w-fit rounded-full bg-[#fdf1d6] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-[#7a4e00]\">{t(\"card_test_mode\")}</span>}\n              </div>"
}
]
},
{
"path": "apps/web-storefront/app/signup/page.tsx",
"edits": [
{
"old": "  return (\n    <AuthCard title={t(\"create_account\")} subtitle={t(\"signup_subtitle\")}>\n      <form onSubmit={submit} noValidate className=\"grid gap-4\">",
"new": "  return (\n    <AuthCard title={t(\"create_account\")} info={t(\"signup_subtitle\")}>{/* patch-info-dots */}\n      <form onSubmit={submit} noValidate className=\"grid gap-4\">"
}
]
},
{
"path": "apps/web-storefront/app/login/page.tsx",
"edits": [
{
"old": "  return (\n    <AuthCard title={awaiting ? t(\"two_factor_title\") : t(\"login_title\")} subtitle={awaiting ? t(\"two_factor_login_prompt\") : t(\"login_subtitle\")}>\n      <form onSubmit={submit} noValidate className=\"grid gap-4\">",
"new": "  return (\n    <AuthCard title={awaiting ? t(\"two_factor_title\") : t(\"login_title\")} subtitle={awaiting ? t(\"two_factor_login_prompt\") : undefined} info={awaiting ? undefined : t(\"login_subtitle\")}>{/* patch-info-dots: the code prompt stays (an instruction) */}\n      <form onSubmit={submit} noValidate className=\"grid gap-4\">"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  ship_together_info: \"What is this?\",      // patch-ship-together\n  ship_together_info_text: \"Your parts come from several suppliers. With this on, we keep the parts that arrive first at our hub and send everything to you in one delivery.\",",
"new": "  ship_together_info: \"What is this?\",      // patch-ship-together\n  more_info: \"More information\",      // patch-info-dots\n  ship_together_info_text: \"Your parts come from several suppliers. With this on, we keep the parts that arrive first at our hub and send everything to you in one delivery.\","
},
{
"old": "  ship_together_info: \"ما هذا؟\",      // patch-ship-together\n  ship_together_info_text: \"قطعك من عدة موردين. عند التفعيل نحتفظ بالقطع التي تصل أولاً في مركزنا ونرسل لك كل شيء في توصيلة واحدة.\",",
"new": "  ship_together_info: \"ما هذا؟\",      // patch-ship-together\n  more_info: \"مزيد من المعلومات\",      // patch-info-dots\n  ship_together_info_text: \"قطعك من عدة موردين. عند التفعيل نحتفظ بالقطع التي تصل أولاً في مركزنا ونرسل لك كل شيء في توصيلة واحدة.\","
}
]
},
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "import { FONT_IMPORT, C, disp, body, mono, SHADOW } from \"./theme\";\nimport { useAutoRefresh, setIfChanged, sameData } from \"./autoRefresh\";",
"new": "import { FONT_IMPORT, C, disp, body, mono, SHADOW } from \"./theme\";\nimport InfoTip from \"./components/InfoTip\";      // patch-info-dots\nimport { useAutoRefresh, setIfChanged, sameData } from \"./autoRefresh\";"
},
{
"old": "        <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: \"0.14em\", textTransform: \"uppercase\", color: C.signal, marginBottom: 6 }}>Leap admin</div>\n        <div style={{ ...disp, fontSize: 28, lineHeight: \"34px\", fontWeight: 800, letterSpacing: \"-0.02em\", color: HEADER.text }}>{title}</div>\n        {subtitle && <div style={{ ...body, fontSize: 13, lineHeight: \"19px\", color: HEADER.soft, marginTop: 4, maxWidth: 760 }}>{subtitle}</div>}\n      </div>",
"new": "        <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: \"0.14em\", textTransform: \"uppercase\", color: C.signal, marginBottom: 6 }}>Leap admin</div>\n        {/* patch-info-dots: the page's description is behind the \"i\" at the end of the title (\"Loading…\" stays a line: it is a state) */}\n        <div style={{ ...disp, fontSize: 28, lineHeight: \"34px\", fontWeight: 800, letterSpacing: \"-0.02em\", color: HEADER.text, display: \"flex\", alignItems: \"center\", gap: 10 }}>{title}{subtitle && subtitle !== \"Loading…\" && <InfoTip dark size={20} text={subtitle} testId=\"page-info\" />}</div>\n        {subtitle === \"Loading…\" && <div style={{ ...body, fontSize: 13, lineHeight: \"19px\", color: HEADER.soft, marginTop: 4, maxWidth: 760 }}>{subtitle}</div>}\n      </div>"
}
]
},
{
"path": "apps/admin-dashboard/src/components/InfoTip.jsx",
"create": "// patch-info-dots (as the supplier portal's patch-supplier-info-tips): an \"i\" button beside a title; a tap or click shows the title's description in a small card (a tap or click\n// anywhere else, Esc or scrolling closes it). Used in place of the grey description lines, on every device.\nimport React, { useEffect, useRef, useState } from \"react\";\nimport { createPortal } from \"react-dom\";\n\nexport default function InfoTip({ text, dark = false, size = 18, testId = \"info-tip\" }) {\n  const [at, setAt] = useState(null);\n  const btn = useRef(null);\n  useEffect(() => {\n    if (!at) return undefined;\n    const away = (e) => {\n      if (btn.current && btn.current.contains(e.target)) return;\n      if (e.target && e.target.closest && e.target.closest(\"[data-info-pop]\")) return;\n      setAt(null);\n    };\n    const key = (e) => { if (e.key === \"Escape\") setAt(null); };\n    const close = () => setAt(null);\n    document.addEventListener(\"pointerdown\", away, true);\n    window.addEventListener(\"keydown\", key);\n    window.addEventListener(\"scroll\", close, true);\n    window.addEventListener(\"resize\", close);\n    return () => {\n      document.removeEventListener(\"pointerdown\", away, true);\n      window.removeEventListener(\"keydown\", key);\n      window.removeEventListener(\"scroll\", close, true);\n      window.removeEventListener(\"resize\", close);\n    };\n  }, [at]);\n  if (!text) return null;\n  const open = () => {\n    const r = btn.current.getBoundingClientRect();\n    const W = Math.min(300, window.innerWidth - 16);\n    const left = Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8));\n    const below = r.bottom + 160 < window.innerHeight;\n    setAt(below ? { left, top: r.bottom + 8, W } : { left, bottom: window.innerHeight - r.top + 8, W });\n  };\n  return (\n    <>\n      <button ref={btn} type=\"button\" data-testid={testId} aria-label=\"i\" aria-expanded={Boolean(at)}\n        onClick={(e) => { e.stopPropagation(); e.preventDefault(); if (at) setAt(null); else open(); }}\n        style={{ display: \"inline-grid\", placeItems: \"center\", width: size, height: size, flex: \"none\", padding: 0, margin: 0, boxSizing: \"border-box\", borderRadius: \"50%\",\n          border: `1.5px solid ${dark ? \"rgba(255,255,255,0.6)\" : \"#9AA3AF\"}`, background: at ? (dark ? \"rgba(255,255,255,0.18)\" : \"#EEF1F4\") : \"transparent\",\n          color: dark ? \"#fff\" : \"#636B78\", fontFamily: \"Georgia, 'Times New Roman', serif\", fontStyle: \"italic\", fontWeight: 700, fontSize: Math.round(size * 0.62), lineHeight: 1,\n          letterSpacing: 0, textTransform: \"none\", cursor: \"pointer\", verticalAlign: \"middle\" }}>i</button>\n      {at && createPortal(\n        <div data-info-pop=\"\" role=\"tooltip\" style={{ position: \"fixed\", zIndex: 3000, left: at.left, top: at.top, bottom: at.bottom, width: at.W, boxSizing: \"border-box\",\n          background: \"#fff\", color: \"#14171C\", border: \"1px solid #E4E6EA\", borderRadius: 12, padding: \"10px 12px\", boxShadow: \"0 12px 32px rgba(7,32,47,0.22)\",\n          fontFamily: \"'Manrope', 'Noto Sans SC', sans-serif\", fontSize: 12.5, fontWeight: 500, lineHeight: 1.55, whiteSpace: \"pre-line\", textAlign: \"start\", letterSpacing: 0, textTransform: \"none\" }}>\n          {text}\n        </div>,\n        document.body\n      )}\n    </>\n  );\n}\n"
},
{
"path": "apps/mobile/lib/features/auth/login_screen.dart",
"edits": [
{
"old": "import '../../services/api_client.dart';\n",
"new": "import '../../services/api_client.dart';\nimport '../../widgets/info_dot.dart';      // patch-info-dots\n"
},
{
"old": "            const SizedBox(height: 12),\n            Text(tr(context, 'brand_name'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 28, color: palette.ink)),\n            const SizedBox(height: 6),\n            Text(tr(context, 'login_subtitle'), style: TextStyle(color: palette.muted, fontSize: 13)),\n            const SizedBox(height: 24),",
"new": "            const SizedBox(height: 12),\n            // patch-info-dots: the line under the title is behind the \"i\"\n            Row(children: [\n              Flexible(child: Text(tr(context, 'brand_name'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 28, color: palette.ink))),\n              InfoDot(tr(context, 'login_subtitle'), color: palette.muted, size: 20),\n            ]),\n            const SizedBox(height: 24),"
}
]
},
{
"path": "apps/mobile/lib/features/auth/signup_screen.dart",
"edits": [
{
"old": "import '../../core/language_state.dart';\n",
"new": "import '../../core/language_state.dart';\nimport '../../widgets/info_dot.dart';      // patch-info-dots\n"
},
{
"old": "            const SizedBox(height: 12),\n            Text(tr(context, 'brand_name'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 28, color: palette.ink)),\n            const SizedBox(height: 6),\n            Text(tr(context, 'signup_subtitle'), style: TextStyle(color: palette.muted, fontSize: 13)),\n            const SizedBox(height: 24),",
"new": "            const SizedBox(height: 12),\n            // patch-info-dots: the line under the title is behind the \"i\"\n            Row(children: [\n              Flexible(child: Text(tr(context, 'brand_name'), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 28, color: palette.ink))),\n              InfoDot(tr(context, 'signup_subtitle'), color: palette.muted, size: 20),\n            ]),\n            const SizedBox(height: 24),"
}
]
},
{
"path": "apps/mobile/lib/features/orders/order_detail_screen.dart",
"edits": [
{
"old": "import '../../core/currency_state.dart';\n",
"new": "import '../../core/currency_state.dart';\nimport '../../widgets/info_dot.dart';      // patch-info-dots\n"
},
{
"old": "                const SizedBox(width: 8),\n                Expanded(child: Text(tr(context, 'english_address_title'), style: const TextStyle(fontWeight: FontWeight.w700))),\n              ],\n            ),\n            const SizedBox(height: 6),\n            Text(tr(context, 'english_address_intro'), style: TextStyle(fontSize: 12.5, color: LeapPalette.of(context).muted)),\n            const SizedBox(height: 10),",
"new": "                const SizedBox(width: 8),\n                Flexible(child: Text(tr(context, 'english_address_title'), style: const TextStyle(fontWeight: FontWeight.w700))),\n                InfoDot(tr(context, 'english_address_intro'), color: LeapPalette.of(context).muted),      // patch-info-dots\n              ],\n            ),\n            const SizedBox(height: 10),"
}
]
},
{
"path": "apps/mobile/lib/features/account/account_screen.dart",
"edits": [
{
"old": "import 'site_pages.dart';\n",
"new": "import 'site_pages.dart';\nimport '../../widgets/info_dot.dart';      // patch-info-dots\n"
},
{
"old": "      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [\n        Text(tr(context, 'about_you_title'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),\n        const SizedBox(height: 4),\n        Text(tr(context, 'about_you_text'), style: TextStyle(fontSize: 13, color: muted, height: 1.35)),\n        const SizedBox(height: 12),",
"new": "      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [\n        Row(children: [      // patch-info-dots\n          Flexible(child: Text(tr(context, 'about_you_title'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),\n          InfoDot(tr(context, 'about_you_text'), color: muted),\n        ]),\n        const SizedBox(height: 12),"
}
]
},
{
"path": "apps/mobile/lib/features/account/referrals_screen.dart",
"edits": [
{
"old": "import '../../services/api_client.dart';\n",
"new": "import '../../services/api_client.dart';\nimport '../../widgets/info_dot.dart';      // patch-info-dots\n"
},
{
"old": "    return Scaffold(\n      appBar: AppBar(title: Text(tr(context, 'referrals'))),\n      body: _errorMessage != null",
"new": "    return Scaffold(\n      appBar: AppBar(title: Row(mainAxisSize: MainAxisSize.min, children: [Text(tr(context, 'referrals')), InfoDot(tr(context, 'referral_explainer'))])),      // patch-info-dots\n      body: _errorMessage != null"
},
{
"old": "                    children: [\n                      Text(\n                        tr(context, 'referral_explainer'),\n                        style: TextStyle(fontSize: 13, color: palette.muted),\n                      ),\n                      const SizedBox(height: 20),\n                      // Real bento-style stat cards (new), matching the",
"new": "                    children: [\n                      // Real bento-style stat cards (new), matching the"
}
]
},
{
"path": "apps/mobile/lib/features/checkout/checkout_screen.dart",
"edits": [
{
"old": "import '../../widgets/cart_price_lines.dart';\n",
"new": "import '../../widgets/cart_price_lines.dart';\nimport '../../widgets/info_dot.dart';      // patch-info-dots\n"
},
{
"old": "          const SizedBox(height: 8),\n          KeyedSubtree(key: _paymentSectionKey, child: Text(tr(context, 'payment_method'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),\n          const SizedBox(height: 8),",
"new": "          const SizedBox(height: 8),\n          KeyedSubtree(key: _paymentSectionKey, child: Row(children: [      // patch-info-dots: the card note is behind the \"i\"\n            Text(tr(context, 'payment_method'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),\n            if (_cardChosen) InfoDot('🔒 ${tr(context, 'card_pay_note')}', color: LeapPalette.of(context).muted, size: 16),\n          ])),\n          const SizedBox(height: 8),"
},
{
"old": "                  ),\n                Text('🔒 ${tr(context, 'card_pay_note')}', style: TextStyle(fontSize: 12.5, color: LeapPalette.of(context).muted)),\n              ]),",
"new": "                  ),\n              ]),"
}
]
},
{
"path": "apps/mobile/lib/widgets/info_dot.dart",
"create": "// patch-info-dots: a title's description is behind a small \"i\" at the end of the title: a tap shows it (and it closes by itself, or with\n// another tap anywhere). Same as the website and the portals.\nimport 'package:flutter/material.dart';\n\nclass InfoDot extends StatelessWidget {\n  const InfoDot(this.text, {super.key, this.color, this.size = 18});\n  final String text;\n  final Color? color;\n  final double size;\n\n  @override\n  Widget build(BuildContext context) {\n    if (text.trim().isEmpty) return const SizedBox.shrink();\n    final c = color ?? const Color(0xFF6B7A86);\n    return Padding(\n      padding: const EdgeInsetsDirectional.only(start: 6),\n      child: Tooltip(\n        message: text,\n        triggerMode: TooltipTriggerMode.tap,\n        showDuration: const Duration(seconds: 8),\n        preferBelow: true,\n        margin: const EdgeInsets.symmetric(horizontal: 16),\n        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),\n        textStyle: const TextStyle(fontSize: 13, height: 1.4, color: Color(0xFF14212B)),\n        decoration: BoxDecoration(\n          color: Colors.white,\n          borderRadius: BorderRadius.circular(10),\n          border: Border.all(color: const Color(0xFFE3E8EC)),\n          boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 18, offset: Offset(0, 8))],\n        ),\n        child: Container(\n          width: size,\n          height: size,\n          alignment: Alignment.center,\n          decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c, width: 1.5)),\n          child: Text('i', style: TextStyle(fontSize: size * 0.62, fontWeight: FontWeight.w800, fontStyle: FontStyle.italic, color: c, height: 1)),\n        ),\n      ),\n    );\n  }\n}\n"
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
