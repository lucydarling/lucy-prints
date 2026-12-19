import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { sendFeedbackNotification } from "@/lib/email";
import { buildFeedbackEmail, parseFeedback } from "@/lib/feedback";
import { checkRateLimit, RATE_LIMITS, getClientIp, tooManyRequestsResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * POST /api/feedback  { message, email?, page?, sessionToken?, website? }
 * Stores one "Tell us what you think" note (table feedback) and emails it to
 * Kevin. The note is saved first: if the email can't go, the note is not lost
 * and the customer still sees "thank you". `website` is a hidden trap field:
 * filled in means a bot, which gets a quiet 200 and nothing stored.
 * Logs never carry the message or the address.
 */
export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(getClientIp(req), RATE_LIMITS.feedbackPerIp);
  if (!rl.success) return tooManyRequestsResponse(rl.retryAfterSeconds);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const parsed = parseFeedback(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { message, replyEmail, page, honeypot } = parsed.value;
  if (honeypot) return NextResponse.json({ success: true });

  if (!supabaseAdmin) {
    console.error("[feedback] outcome=no-database");
    return NextResponse.json({ error: "Couldn't send that" }, { status: 500 });
  }

  // The book session is optional (the form is open to anyone on any page).
  let sessionId: string | null = null;
  let bookTheme: string | null = null;
  const token = typeof body.sessionToken === "string" ? body.sessionToken : null;
  if (token) {
    const { data: session } = await supabaseAdmin
      .from("sessions")
      .select("id, book_theme")
      .eq("token", token)
      .maybeSingle();
    if (session) {
      sessionId = session.id as string;
      bookTheme = (session.book_theme as string | null) ?? null;
    }
  }

  const { error } = await supabaseAdmin
    .from("feedback")
    .insert({ session_id: sessionId, message, reply_email: replyEmail, page, book_theme: bookTheme });
  if (error) {
    console.error(`[feedback] outcome=insert-failed reason=${error.message}`);
    return NextResponse.json({ error: "Couldn't send that" }, { status: 500 });
  }

  try {
    await sendFeedbackNotification(buildFeedbackEmail({ message, replyEmail, page, bookTheme }), sessionId);
    console.log(`[feedback] outcome=stored-and-emailed page=${page}`);
  } catch (err) {
    // Stored already; Kevin can read it in the table. email_sends has the failure.
    console.error(`[feedback] outcome=stored-email-failed reason=${err instanceof Error ? err.message : String(err)}`);
  }
  return NextResponse.json({ success: true });
}
