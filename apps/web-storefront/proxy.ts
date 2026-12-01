import { NextResponse, type NextRequest } from "next/server";
import { LANG_HEADER, splitLang } from "@/lib/i18n";

// The language is part of the address: /ar/search is the Arabic search page, /search the English one. This turns /ar/... into the normal route (so every page
// exists once) and tells the page which language was asked for in a header. The header is ALWAYS set here, overwriting anything the visitor sent, so it cannot be spoofed.
export function proxy(request: NextRequest) {
  const { lang, path } = splitLang(request.nextUrl.pathname);
  const headers = new Headers(request.headers);
  headers.set(LANG_HEADER, lang);
  if (lang === "ar") {
    const url = request.nextUrl.clone();
    url.pathname = path;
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
