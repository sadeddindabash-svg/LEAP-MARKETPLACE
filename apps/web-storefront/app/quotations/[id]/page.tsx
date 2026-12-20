"use client";

import { useEffect, useState } from "react";
import InfoDot from "@/components/InfoDot";      // patch-quote-fixes
import { useParams } from "next/navigation";
import Link from "@/components/LocLink";
import SignInPrompt from "@/components/SignInPrompt";
import { getAuthToken, useAuth } from "@/components/AuthProvider";
import { useLang, useT } from "@/components/LangProvider";
import { useCurrency } from "@/components/CurrencyProvider";
import { useLocRouter } from "@/components/useLocRouter";
import { useOptionalCart } from "@/components/CartProvider";
import QuotationDocument from "@/components/QuotationDocument";
import QuotationShares from "@/components/QuotationShares";
import QuotationStateBanner from "@/components/QuotationStateBanner";
import { fetchMyQuotation, quoteErrorText, renewQuotation, type Quotation } from "@/lib/quotations";

const outline = "inline-flex min-h-11 items-center justify-center rounded-[10px] border-[1.5px] border-navy px-4 text-sm font-bold text-navy hover:bg-chalk disabled:opacity-50 max-sm:flex-1";

// One of the buyer's quotations: the link to send (copy or share), the PDF, how often the link was opened, each share (the buyer can confirm their own
// here too), and, when it has expired, a new one with the same parts at today's prices.
export default function MyQuotationPage() {
  const params = useParams();
  const id = String(params.id ?? "");
  const { user, isLoading } = useAuth();
  const lang = useLang();
  const t = useT();
  const { code: currencyCode } = useCurrency();
  const router = useLocRouter();
  const cart = useOptionalCart();
  const [quote, setQuote] = useState<Quotation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const [version, setVersion] = useState(0);      // a share confirmed here: read the quotation again (its order, the payer's details)
  useEffect(() => {
    if (!user) return;
    const token = getAuthToken();
    if (!token) return;
    let current = true;
    fetchMyQuotation(token, id, lang).then((q) => { if (current) setQuote(q); }).catch((e) => { if (current) setError(quoteErrorText(e, t)); });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, id, lang, version]);

  if (isLoading) return <div className="mx-auto max-w-5xl px-4 py-10 sm:px-8" aria-busy="true">{t("search_loading")}</div>;
  if (!user) return <SignInPrompt messageKey="login_for_quotations" next={`/quotations/${id}`} />;
  if (error) return <p role="alert" className="mx-auto max-w-5xl px-4 py-10 font-semibold text-[#a12a21] sm:px-8">{error}</p>;
  if (!quote) return <div className="mx-auto max-w-5xl px-4 py-10 text-muted sm:px-8" aria-busy="true">{t("search_loading")}</div>;

  const link = quote.link ?? "";
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link stays shown, to copy by hand */ } };
  const share = async () => { try { await navigator.share({ title: `${t("quote_doc_title_case")} ${quote.id}`, url: link }); } catch { /* closed or not supported */ } };
  const renew = async () => {
    const token = getAuthToken();
    if (!token) return;
    setBusy(true);
    try { const next = await renewQuotation(token, quote.id, lang, currencyCode); router.push(`/quotations/${encodeURIComponent(next.id)}`); }
    catch (e) { setError(quoteErrorText(e, t)); setBusy(false); }
  };
  // "Order these parts": they go to the basket with the quotation's quantities, marked as its parts (grouped under it there), and only they are ticked.
  const orderParts = async () => {
    if (!cart) return;
    setBusy(true);
    try {
      await cart.addFromQuotation(quote.id, quote.items.map((i) => ({ productId: i.productId, quantity: i.quantity })));
      router.push("/cart");
    } catch (e) { setError(e instanceof Error && e.message ? e.message : t("generic_error")); setBusy(false); }
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    // [&>*]:min-w-0: nothing in it may grow wider than the screen (a phone)
    <div className="mx-auto grid max-w-5xl gap-2 px-4 pb-8 pt-2 sm:px-8 [&>*]:min-w-0">
      <Link href="/quotations" className="text-sm font-semibold text-navy underline underline-offset-4">{t("my_quotations")}</Link>
      <QuotationStateBanner quote={quote} orderLink />
      {quote.state === "open" && (
        <section className="rounded-[14px] border border-line bg-white p-3" aria-labelledby="quote-send">
          <h2 id="quote-send" className="flex items-center text-lg font-bold text-navy">{t("quote_send_title")}<InfoDot text={t("quote_send_lead")} /></h2>      {/* patch-quote-fixes: the explanation is in the (i) */}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code data-testid="quotation-link" className="min-w-0 flex-1 truncate rounded-lg bg-[#f4f6f8] px-3 py-2.5 text-sm max-sm:basis-full" dir="ltr">{link}</code>
            <button type="button" onClick={copy} className={outline}>{copied ? t("quote_link_copied") : t("quote_copy_link")}</button>
            {canShare && <button type="button" onClick={share} className={outline}>{t("quote_share_link")}</button>}
            <Link href={`/q/${encodeURIComponent(quote.code)}/print`} target="_blank" className={`${outline} max-sm:basis-full`}>{t("quote_download_pdf")}</Link>
          </div>
          {typeof quote.openCount === "number" && <p className="mt-2 text-xs text-muted">{t("quote_opened", { n: quote.openCount })}</p>}
        </section>
      )}
      {quote.state === "open" && !quote.orderId && cart && (
        <div className="grid justify-items-start gap-1">
          <button type="button" onClick={orderParts} disabled={busy} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-gradient-to-b from-[#ffd567] via-signal to-signal-dark px-6 font-extrabold text-on-signal shadow-[0_5px_12px_rgba(227,159,12,0.4)] hover:brightness-105 disabled:opacity-50"><span aria-hidden="true">🛒</span>{t("quote_order_parts")}</button>
          <p className="text-[12.5px] text-muted">{t("quote_order_parts_sub")}</p>
        </div>
      )}
      {quote.state === "expired" && (
        <button type="button" onClick={renew} disabled={busy} className="inline-flex min-h-12 items-center justify-self-start rounded-[10px] bg-signal px-6 font-bold text-on-signal hover:bg-signal-dark disabled:opacity-50">{t("quote_renew")}</button>
      )}
      <QuotationDocument quote={quote} />
      <QuotationShares quote={quote} onChange={() => setVersion((n) => n + 1)} />
    </div>
  );
}
