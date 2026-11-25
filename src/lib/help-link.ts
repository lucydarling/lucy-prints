/**
 * "Need help?" mailto builder. One place builds the email so every help link
 * in the app gives customer service the same details.
 *
 * The book reference is the FIRST 6 CHARACTERS of the session token, never the
 * whole token: the full token is the magic-link key to the book (it works like
 * a password), so it must never be put in an email a customer sends. Six
 * characters of a 24-character base64url token is enough to find the session
 * (see the lookup query in the PR description) and not enough to open it.
 */

export const HELP_EMAIL = "customerservice@lucydarling.com";
export const HELP_SUBJECT = "Photo Lab help";
export const BOOK_REFERENCE_LENGTH = 6;
const USER_AGENT_MAX = 120;

export interface HelpContext {
  /** Full session token, or null/undefined when the book isn't saved yet. Only a prefix is ever used. */
  sessionToken?: string | null;
  /** Book name as the customer sees it, e.g. "Little Artist". */
  bookName?: string | null;
  babyName?: string | null;
  /** Page the customer is on, e.g. "/upload". */
  page?: string | null;
  userAgent?: string | null;
  /** When the help link was used. Defaults to now. */
  now?: Date;
  /** What just happened, e.g. the error text the customer saw. */
  whatHappened?: string | null;
}

/** The short reference customer service searches for, or null with no token. */
export function shortBookReference(sessionToken: string | null | undefined): string | null {
  const token = (sessionToken ?? "").trim();
  if (!token) return null;
  return token.slice(0, BOOK_REFERENCE_LENGTH);
}

function clean(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** The plain-text body of the help email (before URL encoding). */
export function buildHelpBody(ctx: HelpContext): string {
  const lines: string[] = [];
  // DRAFT copy — pending Haily.
  lines.push("Hi Lucy Darling team,");
  lines.push("");
  const what = clean(ctx.whatHappened);
  if (what) lines.push(`What happened: ${what}`);
  lines.push("I need help with my Photo Lab book. Here's what I'm seeing:");
  lines.push("");
  lines.push("");
  lines.push("--- Please leave the lines below so we can find your book ---");

  const book = clean(ctx.bookName);
  if (book) lines.push(`Book: ${book}`);
  const baby = clean(ctx.babyName);
  if (baby) lines.push(`Baby: ${baby}`);
  const ref = shortBookReference(ctx.sessionToken);
  if (ref) lines.push(`Book reference: ${ref}`);
  const page = clean(ctx.page);
  if (page) lines.push(`Page: ${page}`);
  const ua = clean(ctx.userAgent).slice(0, USER_AGENT_MAX);
  if (ua) lines.push(`Device: ${ua}`);
  lines.push(`Time: ${(ctx.now ?? new Date()).toISOString()}`);
  return lines.join("\r\n");
}

/** The full mailto: URL, subject and body percent-encoded. */
export function buildHelpMailto(ctx: HelpContext = {}): string {
  const subject = encodeURIComponent(HELP_SUBJECT);
  const body = encodeURIComponent(buildHelpBody(ctx));
  return `mailto:${HELP_EMAIL}?subject=${subject}&body=${body}`;
}
