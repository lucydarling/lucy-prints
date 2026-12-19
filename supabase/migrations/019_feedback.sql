-- 019: feedback — what customers type into the "Tell us what you think" form.
-- Approved by Kevin 2026-12-19. Creates one new table and touches nothing else.
-- Apply BEFORE deploying the form (if the table is missing, the route answers
-- 500 and the form shows the email fallback; nothing else is affected).
--
--   message      what they wrote (1 to 2000 characters)
--   reply_email  optional, only if they typed one to get a reply. This is the
--                one piece of personal data here; it is never used for
--                marketing and never added to a list.
--   session_id   the book session they were in, when there was one (SET NULL
--                so test cleanup can still delete sessions)
--   page         which screen they were on (allow-listed in src/lib/feedback.ts)
--   book_theme   the book open at the time, if any
-- Each submission is also emailed to Kevin as it arrives.

CREATE TABLE IF NOT EXISTS feedback (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  session_id   uuid REFERENCES sessions(id) ON DELETE SET NULL,
  message      text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  reply_email  text CHECK (reply_email IS NULL OR char_length(reply_email) <= 200),
  page         text,
  book_theme   text
);

CREATE INDEX IF NOT EXISTS feedback_created_idx ON feedback (created_at);

-- RLS on, no policies: default-deny for anon and authenticated. Only the
-- service_role key (the /api/feedback route) bypasses RLS.
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
