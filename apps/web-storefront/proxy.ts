import { NextResponse, type NextRequest } from "next/server";
import { LANG_HEADER, splitLang } from "@/lib/i18n";

// The language is part of the address: /ar/search is the Arabic search page, /search the English one. This turns /ar/... into the normal route (so every page
// exists once) and tells the page which language was asked for in a header. The header is ALWAYS set here, overwriting anything the visitor sent, so it cannot be spoofed.
// patch-arabic-second-pass: on the server Next sends the rewritten request through ITSELF once more (as a plain http request to localhost), and this
// proxy runs again on "/search": it used to set the language to English there, so every Arabic page came out English. The rewrite now carries a
// marker in the address (?__leap_lang=ar) that the second pass reads. (A visitor who types the marker just gets the Arabic page: harmless, and the
// address differs, so a cache can never mix the two languages.)
export const LANG_MARK = "__leap_lang";
export function proxy(request: NextRequest) {
  const { lang: fromPath, path } = splitLang(request.nextUrl.pathname);
  const lang = fromPath === "ar" || request.nextUrl.searchParams.get(LANG_MARK) === "ar" ? "ar" : "en";
  const headers = new Headers(request.headers);
  headers.set(LANG_HEADER, lang);
  if (fromPath === "ar") {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.searchParams.set(LANG_MARK, "ar");      // patch-arabic-second-pass
    // patch-arabic-proxy-http: behind nginx the request says https (X-Forwarded-Proto) but Next itself listens on plain http on localhost. A rewrite to
    // https://localhost:3000 is then not "the same site" for Next: it tries to fetch it over TLS from its own plain-http port ("Failed to proxy ...
    // EPROTO wrong version number") and every Arabic page answered "Internal Server Error". On localhost the rewrite keeps http, so Next serves it inside.
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") url.protocol = "http:";
    return NextResponse.rewrite(url, { request: { headers } });
  }
  return NextResponse.next({ request: { headers } });
}

// Pages only: not Next's own files, the API, or files with an extension (favicon, robots.txt, sitemap.xml, images).
export const config = { matcher: ["/((?!_next/|api/|.*\\..*).*)"] };
