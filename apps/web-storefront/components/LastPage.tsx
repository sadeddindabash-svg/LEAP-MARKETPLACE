"use client";

// patch-quote-fixes (sign-in return): remembers the last page the person was on (not a sign-in page), so signing in or creating an account
// goes back there, signed in (My garage, Get a quotation, Orders, Checkout...), even when the "Sign in" link did not say where to come back to.
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { splitLang } from "@/lib/i18n";

const KEY = "leap.lastPage";
const AUTH = ["/login", "/signup", "/forgot-password", "/reset-password", "/verify-email"];

export function isAuthPath(path: string): boolean {
  const rest = splitLang(path.split(/[?#]/)[0]).path;
  return AUTH.some((a) => rest === a || rest.startsWith(`${a}/`));
}

/** The page to go back to after signing in: the page remembered, else null. */
export function lastPage(): string | null {
  try { const p = safeNext(window.sessionStorage.getItem(KEY)); return p && !isAuthPath(p) ? p : null; } catch { return null; }
}

export default function LastPage() {
  const path = usePathname();
  useEffect(() => {
    if (!path || isAuthPath(path)) return;
    try { window.sessionStorage.setItem(KEY, `${path}${window.location.search}`); } catch { /* private mode: nothing remembered */ }
  }, [path]);
  return null;
}
