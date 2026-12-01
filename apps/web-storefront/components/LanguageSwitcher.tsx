"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { switchLangPath } from "@/lib/i18n";
import { useLang, useT } from "./LangProvider";

/** Opens the same page in the other language (a real link, so a search engine and a keyboard both follow it).
 *  patch-lang-switch-reload: a PLAIN link (a full page load), not Next's client link. /ar/... and /... are the same route behind proxy.ts, and the
 *  language is set in the root layout from the address; a client-side move keeps that layout as it was, so the page stayed in the old language
 *  ("nothing happens"). A full load renders the whole page, layout included, in the new language. */
export default function LanguageSwitcher() {
  const lang = useLang();
  const t = useT();
  const pathname = usePathname() || "/";
  const search = useSearchParams().toString();
  const to = lang === "ar" ? "en" : "ar";
  return (
    <a href={switchLangPath(pathname, search, to)} hrefLang={to} lang={to} className="hover:underline">
      {t("other_language_name")}
    </a>
  );
}
