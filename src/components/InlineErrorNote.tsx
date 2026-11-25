"use client";

import { HelpLink } from "@/components/HelpLink";

/**
 * A short error shown in place, with a "Need help?" link. Used where the app
 * used to call alert(): a native alert can't hold a link, and it disappears
 * the moment the customer taps OK. Callers keep the message in state and clear
 * it when the customer tries again.
 */
export function InlineErrorNote({
  message,
  className = "mt-1 text-xs leading-snug text-red-600",
}: {
  message: string | null;
  className?: string;
}) {
  if (!message) return null;
  return (
    <p role="alert" className={className}>
      {message}{" "}
      {/* DRAFT copy — pending Haily. */}
      <HelpLink whatHappened={message} className="underline underline-offset-2 whitespace-nowrap" />
    </p>
  );
}
