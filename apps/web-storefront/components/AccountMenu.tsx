"use client";

import Link from "@/components/LocLink";
import { useAuth } from "@/components/AuthProvider";
import { useT } from "@/components/LangProvider";

const userIcon = (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></svg>
);
const trigger = "flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-white hover:bg-white/10";

/** Sign in when signed out; when signed in, "Account" opens the My account page (patch-account-page: nothing drops down; the menu is beside the page on a computer, as tiles on it on an iPad or a phone). */
export default function AccountMenu() {
  const { user, isLoading } = useAuth();
  const t = useT();
  if (isLoading) return <span className="min-h-11 min-w-16" aria-hidden="true" />;
  if (!user) {
    return <Link href="/login" className={trigger}>{userIcon}<span>{t("sign_in")}</span></Link>;
  }
  return <Link href="/account" data-testid="header-account" className={trigger}>{userIcon}<span>{t("account")}</span></Link>;
}
