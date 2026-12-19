import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeedback, buildFeedbackEmail, pageFromPath, FEEDBACK_MAX_LENGTH } from "@/lib/feedback";

test("a note is required and trimmed", () => {
  assert.equal(parseFeedback({ message: "   " }).ok, false);
  assert.equal(parseFeedback(null).ok, false);
  assert.equal(parseFeedback([]).ok, false);
  const r = parseFeedback({ message: "  love it  " });
  assert.ok(r.ok && r.value.message === "love it" && r.value.replyEmail === null);
});

test("too-long notes are refused", () => {
  assert.equal(parseFeedback({ message: "x".repeat(FEEDBACK_MAX_LENGTH + 1) }).ok, false);
  assert.equal(parseFeedback({ message: "x".repeat(FEEDBACK_MAX_LENGTH) }).ok, true);
});

test("email is optional but must look like one when given", () => {
  assert.equal(parseFeedback({ message: "hi", email: "" }).ok, true);
  assert.equal(parseFeedback({ message: "hi", email: "nope" }).ok, false);
  const r = parseFeedback({ message: "hi", email: " a@b.com " });
  assert.ok(r.ok && r.value.replyEmail === "a@b.com");
});

test("unknown pages fall back to other; honeypot is detected", () => {
  const r = parseFeedback({ message: "hi", page: "<script>", website: "http://spam" });
  assert.ok(r.ok && r.value.page === "other" && r.value.honeypot === true);
  assert.equal(pageFromPath("/"), "home");
  assert.equal(pageFromPath("/review"), "review");
  assert.equal(pageFromPath("/resume/abc123token"), "resume");
  assert.equal(pageFromPath("/something-else"), "other");
});

test("email to Kevin escapes HTML and sets reply-to only with an address", () => {
  const withReply = buildFeedbackEmail({ message: "<b>hi</b> & bye", replyEmail: "a@b.com", page: "review", bookTheme: "little_artist" });
  assert.ok(withReply.html.includes("&lt;b&gt;hi&lt;/b&gt; &amp; bye"));
  assert.equal(withReply.replyTo, "a@b.com");
  assert.ok(withReply.html.includes("little_artist"));
  const anon = buildFeedbackEmail({ message: "x".repeat(100), replyEmail: null, page: "home" });
  assert.equal("replyTo" in anon, false);
  assert.ok(anon.subject.endsWith("…"));
  assert.ok(anon.html.includes("no reply is possible"));
});
