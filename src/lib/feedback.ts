/**
 * "Tell us what you think" form (table `feedback`, migration 019).
 * Pure helpers shared by the route, the form and the tests: input checks and
 * the email Kevin gets for each submission. Nothing here touches the network.
 */

export const FEEDBACK_MAX_LENGTH = 2000;
export const FEEDBACK_PAGES = ["home", "upload", "review", "resume", "other"] as const;
export type FeedbackPage = (typeof FEEDBACK_PAGES)[number];

export interface FeedbackInput {
  message: string;
  replyEmail: string | null;
  page: FeedbackPage;
  /** Hidden field real people never fill in. */
  honeypot: boolean;
}

export type FeedbackParse = { ok: true; value: FeedbackInput } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function pageFromPath(pathname: string | null | undefined): FeedbackPage {
  const first = (pathname ?? "/").split("/").filter(Boolean)[0] ?? "";
  if (first === "") return "home";
  return (FEEDBACK_PAGES as readonly string[]).includes(first) ? (first as FeedbackPage) : "other";
}

/** Validate a raw request body. Unknown fields are ignored. */
export function parseFeedback(raw: unknown): FeedbackParse {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Bad request" };
  const src = raw as Record<string, unknown>;

  const message = typeof src.message === "string" ? src.message.trim() : "";
  if (!message) return { ok: false, error: "Please write a few words first." };
  if (message.length > FEEDBACK_MAX_LENGTH) {
    return { ok: false, error: `Please keep it under ${FEEDBACK_MAX_LENGTH} characters.` };
  }

  let replyEmail: string | null = null;
  if (typeof src.email === "string" && src.email.trim()) {
    const e = src.email.trim();
    if (e.length > 200 || !EMAIL_RE.test(e)) return { ok: false, error: "That email doesn't look right." };
    replyEmail = e;
  }

  const page: FeedbackPage =
    typeof src.page === "string" && (FEEDBACK_PAGES as readonly string[]).includes(src.page)
      ? (src.page as FeedbackPage)
      : "other";

  const honeypot = typeof src.website === "string" && src.website.trim() !== "";
  return { ok: true, value: { message, replyEmail, page, honeypot } };
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The email Kevin gets. Reply goes to the customer when they left an address. */
export function buildFeedbackEmail(info: {
  message: string;
  replyEmail: string | null;
  page: FeedbackPage;
  bookTheme?: string | null;
}): { subject: string; html: string; replyTo?: string } {
  const preview = info.message.replace(/\s+/g, " ").slice(0, 60);
  const subject = `[Photo Lab] Feedback: ${preview}${info.message.length > 60 ? "…" : ""}`;
  const html = `<p style="white-space:pre-wrap">${esc(info.message)}</p>
<hr>
<ul>
<li>Screen: ${esc(info.page)}</li>
${info.bookTheme ? `<li>Book: ${esc(info.bookTheme)}</li>` : ""}
<li>${info.replyEmail ? `Wants a reply: ${esc(info.replyEmail)} (hit reply to answer them)` : "No email left, so no reply is possible."}</li>
</ul>`;
  return { subject, html, ...(info.replyEmail ? { replyTo: info.replyEmail } : {}) };
}
