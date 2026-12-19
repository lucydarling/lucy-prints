"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useSaveStore } from "@/store/save-store";
import { FEEDBACK_COPY as C } from "@/lib/feedback-copy";
import { FEEDBACK_MAX_LENGTH, pageFromPath } from "@/lib/feedback";

/**
 * The form itself. Every field is optional except the note; the email is only
 * for a reply. Sends to /api/feedback, which saves it and emails Kevin.
 */
export function FeedbackForm({ onDone, autoFocus = true }: { onDone?: () => void; autoFocus?: boolean }) {
  const pathname = usePathname();
  const sessionToken = useSaveStore((s) => s.sessionToken);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending" || !message.trim()) return;
    setState("sending");
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, email, website, page: pageFromPath(pathname), sessionToken }),
      });
      if (res.ok) {
        setState("sent");
        return;
      }
      const data = await res.json().catch(() => null);
      setError(res.status === 400 && data?.error ? data.error : C.failed);
      setState("failed");
    } catch {
      setError(C.failed);
      setState("failed");
    }
  }

  if (state === "sent") {
    return (
      <div role="status" className="text-sm text-gray-700">
        <p>{C.thanks}</p>
        {onDone && (
          <button type="button" onClick={onDone} className="mt-3 text-xs text-gray-500 underline hover:text-gray-700">
            {C.close}
          </button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label htmlFor="fb-message" className="block text-xs font-medium text-gray-700 mb-1">{C.messageLabel}</label>
        <textarea
          id="fb-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={FEEDBACK_MAX_LENGTH}
          rows={4}
          autoFocus={autoFocus}
          placeholder={C.messagePlaceholder}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-base sm:text-sm text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        />
      </div>
      <div>
        <label htmlFor="fb-email" className="block text-xs font-medium text-gray-700 mb-1">{C.emailLabel}</label>
        <input
          id="fb-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-base sm:text-sm text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        />
      </div>
      {/* Honeypot: hidden from people and screen readers, bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={state === "sending" || !message.trim()}
        className="px-4 py-2 rounded-lg bg-rose-500 text-white text-sm font-semibold hover:bg-rose-600 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
      >
        {state === "sending" ? C.sending : C.submit}
      </button>
    </form>
  );
}
