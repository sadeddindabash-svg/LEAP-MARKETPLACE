import type { Metadata } from "next";
import Analytics from "@/components/Analytics";      // patch-seo-launch
import VisitCounter from "@/components/VisitCounter";      // patch-visitors
import { FONT_BASE, SITE_FONTS_HREF, SITE_FONT_VARS } from "@/lib/siteFonts";      // patch-fonts-self-hosted
import { CartProvider } from "@/components/CartProvider";
import { CurrencyProvider } from "@/components/CurrencyProvider";
import { GarageProvider } from "@/components/GarageProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { WishlistProvider } from "@/components/WishlistProvider";
import { LangProvider } from "@/components/LangProvider";
import AccountShell from "@/components/AccountShell";
import BackToTop from "@/components/BackToTop";
import PhotoProgress from "@/components/PhotoProgress";      // patch-photo-progress
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { isRtl, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { indexingOff, SITE_NAME, siteUrl } from "@/lib/seo";      // patch-seo-launch
import "./globals.css";
import { cookies } from "next/headers";
import LastPage from "@/components/LastPage";      // patch-quote-fixes: signing in goes back to the page you were on

// patch-price-country: the visitor's country (the leap_country cookie, set by AuthProvider) for the prices on the pages this server builds
// (lib/api.ts adds it to the product requests). Kept on globalThis so every page's copy of lib/api.ts finds it.
(globalThis as unknown as { __leapServerCountry?: () => Promise<string | null> }).__leapServerCountry = async () => {
  try {
    const value = (await cookies()).get("leap_country")?.value;
    return value && /^[A-Z]{2}$/.test(value) ? value : null;
  } catch {
    return null;      // outside a visitor's request (building the site): no country
  }
};
// patch-best-match: the buyer's car of "Shopping for" (the leap_my_car cookie, set by GarageProvider): "Best match" brings its parts up
(globalThis as unknown as { __leapServerCar?: () => Promise<string | null> }).__leapServerCar = async () => {
  try {
    const value = (await cookies()).get("leap_my_car")?.value;
    return value && /^[\w.:~\-]{1,260}$/.test(value) ? value : null;
  } catch {
    return null;
  }
};

// Outfit for English and IBM Plex Sans Arabic for Arabic (the theme is "Navy Workshop": see components/SiteHeader.tsx). JetBrains Mono stays for part numbers and the
// plate-chip fitment badge.
// (The fonts are linked, not downloaded while the site is built: see lib/siteFonts.ts.)

// The title, description and share card follow the page's language (the language is part of the address: /ar/... is Arabic).
export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    // Every relative address in a page's metadata (canonical, share image) is resolved against this: set NEXT_PUBLIC_SITE_URL to the real https address.
    metadataBase: new URL(siteUrl()),
    openGraph: { siteName: SITE_NAME, type: "website", locale: lang === "ar" ? "ar_AR" : "en_US" },
    title: { default: t(lang, "site_title"), template: lang === "ar" ? "%s | ليب لقطع السيارات" : "%s | Leap Auto Parts" },
    description: t(lang, "site_description"),
    ...(indexingOff() ? { robots: { index: false, follow: false } } : {}),      // patch-seo-launch
  };
}

// patch-price-country-2: every page is built for the visitor who asks (prices for THEIR country, from the leap_country cookie), never a copy built
// earlier for someone else. The product data itself is still cached per country for 60 seconds (lib/api.ts), so this stays fast.
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  await cookies();      // patch-price-country-2: this page depends on the visitor's cookies (their country)
  return (
    <html lang={lang} dir={isRtl(lang) ? "rtl" : "ltr"} className="h-full antialiased" style={SITE_FONT_VARS}>
      <head>
        <link rel="preconnect" href={new URL(FONT_BASE).origin} crossOrigin="anonymous" />
        <link rel="stylesheet" href={SITE_FONTS_HREF} />
      </head>
      <body className="flex min-h-full flex-col bg-chalk text-ink max-md:pb-[calc(3.5rem+env(safe-area-inset-bottom))]">
        <LangProvider lang={lang}>
          <AuthProvider>
            <WishlistProvider>
            <GarageProvider>
              <CurrencyProvider>
                <CartProvider>
                  <LastPage />
                  <SiteHeader lang={lang} />
                  {/* the account menu stays on every page it lists (it does nothing on the other pages) */}
                  <main id="main" className="flex-1"><AccountShell>{children}</AccountShell></main>
                  <SiteFooter lang={lang} />
                  <BackToTop />
                  <PhotoProgress />
                  <Analytics />{/* patch-seo-launch */}
                  <VisitCounter />{/* patch-visitors */}
                </CartProvider>
              </CurrencyProvider>
            </GarageProvider>
          </WishlistProvider>
          </AuthProvider>
        </LangProvider>
      </body>
    </html>
  );
}
