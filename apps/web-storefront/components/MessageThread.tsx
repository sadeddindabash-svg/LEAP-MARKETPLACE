"use client";

import { useState } from "react";
import { useT } from "@/components/LangProvider";

// patch-missing-thread-files: the conversation pieces of a return case (the same look as a support ticket's page).

/** A guest without the email in the address is asked for it. */
export function EmailGate({ prompt, onSubmit }: { prompt: string; onSubmit: (email: string) => void }) {
  const t = useT();
  const [email, setEmail] = useState("");
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (email.trim()) onSubmit(email.trim()); }} className="grid max-w-md gap-3 rounded-[14px] border border-line bg-white p-5">
      <p className="text-sm text-muted">{prompt}</p>
      <label className="grid gap-1 text-sm font-semibold">{t("email_label")}<input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-lg border border-line px-3 py-2 text-[15px]" /></label>
      <button type="submit" className="justify-self-start rounded-lg bg-signal px-5 py-2 font-semibold text-on-signal">{t("view_button")}</button>
    </form>
  );
}

/** The status as a pill: green once finished. */
export function StatusPill({ label, done = false }: { label: string; done?: boolean }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-bold ${done ? "bg-[#e3f4ea] text-[#1e7a4f]" : "bg-[#fff4d6] text-navy"}`}>{label}</span>;
}

/** The messages: the buyer's on one side, Leap's on the other. */
export function MessageThread({ messages }: { messages: { senderRole: string; message: string; createdAt?: string }[] }) {
  return (
    <ul className="grid gap-3">
      {messages.map((msg, i) => (
        <li key={`${msg.createdAt ?? ""}-${i}`} className={`flex ${msg.senderRole === "buyer" ? "justify-end" : "justify-start"}`}>
          <p dir="auto" className={`max-w-[75%] whitespace-pre-wrap rounded-[14px] px-4 py-2.5 text-[15px] ${msg.senderRole === "buyer" ? "bg-gauge text-white" : "bg-signal text-on-signal"}`}>{msg.message}</p>
        </li>
      ))}
    </ul>
  );
}

/** The reply box. onSend may throw: the error is shown and the text is kept. */
export function ReplyForm({ onSend }: { onSend: (text: string) => Promise<void> }) {
  const t = useT();
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = reply.trim();
    if (!text || sending) return;
    setSending(true); setError(null);
    try { await onSend(text); setReply(""); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setSending(false); }
  }
  return (
    <>
      <form onSubmit={send} className="mt-6 flex gap-2">
        <input aria-label={t("type_message")} placeholder={t("type_message")} value={reply} onChange={(e) => setReply(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-[15px]" />
        <button type="submit" disabled={sending} className="rounded-lg bg-signal px-5 py-2 font-semibold text-on-signal disabled:opacity-60">{sending ? t("sending") : t("send_button")}</button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-[#a12a21]">{error}</p>}
    </>
  );
}
