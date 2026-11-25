"use client";

import { useSaveStore } from "@/store/save-store";
import { usePhotoStore } from "@/store/photo-store";
import { BOOK_THEMES } from "@/lib/photo-slots";
import { HELP_EMAIL, HELP_SUBJECT, buildHelpMailto } from "@/lib/help-link";

interface Props {
  /** What just happened (e.g. the error text on screen); goes into the email body. */
  whatHappened?: string | null;
  /** Use this token instead of the open book's (e.g. the token in a resume link). Only its first 6 characters are ever sent. */
  sessionToken?: string | null;
  /** Link text. */
  label?: string;
  className?: string;
}

const DEFAULT_CLASS = "underline underline-offset-2 hover:text-gray-900";

/**
 * "Need help?" mailto link. The href starts as a plain subject-only mailto (what
 * the server renders) and is swapped for the full one, with the book reference,
 * page, device and time, at the moment the customer taps it, so those details
 * are current and never read navigator/window during render.
 */
export function HelpLink({ whatHappened, sessionToken: tokenOverride, label = "Need help?", className }: Props) {
  const storeToken = useSaveStore((s) => s.sessionToken);
  const sessionToken = tokenOverride ?? storeToken;
  const savedBabyName = useSaveStore((s) => s.babyName);
  const bookTheme = usePhotoStore((s) => s.bookTheme);

  function fullHref(): string {
    const theme = BOOK_THEMES.find((t) => t.id === bookTheme);
    // A token passed in (a resume link) may belong to a different book than the
    // one open in this browser, so don't pair it with this browser's book/baby.
    const ownBook = tokenOverride == null || tokenOverride === storeToken;
    return buildHelpMailto({
      sessionToken,
      bookName: ownBook ? (theme?.name ?? null) : null,
      babyName: ownBook ? savedBabyName : null,
      page: window.location.pathname,
      userAgent: navigator.userAgent,
      whatHappened,
    });
  }

  return (
    <a
      href={`mailto:${HELP_EMAIL}?subject=${encodeURIComponent(HELP_SUBJECT)}`}
      onClick={(e) => {
        e.currentTarget.href = fullHref();
      }}
      className={className ?? DEFAULT_CLASS}
    >
      {label}
    </a>
  );
}
