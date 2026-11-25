import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOOK_REFERENCE_LENGTH,
  HELP_EMAIL,
  HELP_SUBJECT,
  buildHelpBody,
  buildHelpMailto,
  shortBookReference,
} from "../help-link";

// A real-shaped token: 24 chars, base64url (can contain "-" and "_").
const TOKEN = "Ab3-_xYz9QkLmN2pRsTuVwXy";
const NOW = new Date("2026-11-24T18:30:00.000Z");

/** Decode a mailto URL back to its parts. */
function parse(mailto: string) {
  const url = new URL(mailto);
  return {
    protocol: url.protocol,
    to: decodeURIComponent(url.pathname),
    subject: url.searchParams.get("subject"),
    body: url.searchParams.get("body") ?? "",
  };
}

test("shortBookReference is the first 6 characters of the token", () => {
  assert.equal(BOOK_REFERENCE_LENGTH, 6);
  assert.equal(shortBookReference(TOKEN), "Ab3-_x");
});

test("shortBookReference is null with no token", () => {
  assert.equal(shortBookReference(null), null);
  assert.equal(shortBookReference(undefined), null);
  assert.equal(shortBookReference(""), null);
  assert.equal(shortBookReference("   "), null);
});

test("body includes the short reference and never the full token", () => {
  const body = buildHelpBody({ sessionToken: TOKEN, now: NOW });
  assert.match(body, /Book reference: Ab3-_x\b/);
  assert.ok(!body.includes(TOKEN), "full token must not appear in the body");
  // Not even a long prefix of it.
  assert.ok(!body.includes(TOKEN.slice(0, 8)), "no prefix longer than 6 characters");
  // And never in the encoded mailto either.
  const mailto = buildHelpMailto({ sessionToken: TOKEN, now: NOW });
  assert.ok(!mailto.includes(TOKEN));
  assert.ok(!decodeURIComponent(mailto).includes(TOKEN));
});

test("works with no saved session: reference line is left out", () => {
  const body = buildHelpBody({ sessionToken: null, bookName: "Little Artist", now: NOW });
  assert.ok(!body.includes("Book reference"));
  assert.match(body, /Book: Little Artist/);
  const mailto = buildHelpMailto({ now: NOW });
  const { to, subject } = parse(mailto);
  assert.equal(to, HELP_EMAIL);
  assert.equal(subject, HELP_SUBJECT);
});

test("works with no context at all", () => {
  const mailto = buildHelpMailto();
  assert.ok(mailto.startsWith(`mailto:${HELP_EMAIL}?subject=`));
  const { body } = parse(mailto);
  assert.match(body, /Time: \d{4}-\d{2}-\d{2}T/);
});

test("includes book, baby, page, device and timestamp", () => {
  const body = buildHelpBody({
    sessionToken: TOKEN,
    bookName: "Little Artist",
    babyName: "Emma",
    page: "/upload",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
    now: NOW,
  });
  assert.match(body, /Book: Little Artist/);
  assert.match(body, /Baby: Emma/);
  assert.match(body, /Page: \/upload/);
  assert.match(body, /Device: Mozilla\/5\.0 \(iPhone/);
  assert.match(body, /Time: 2026-11-24T18:30:00\.000Z/);
});

test("the error text is included when passed, left out when not", () => {
  const withError = buildHelpBody({ whatHappened: "That photo is too small to print.", now: NOW });
  assert.match(withError, /What happened: That photo is too small to print\./);
  const without = buildHelpBody({ now: NOW });
  assert.ok(!without.includes("What happened"));
});

test("a long user agent is trimmed", () => {
  const ua = "X".repeat(500);
  const body = buildHelpBody({ userAgent: ua, now: NOW });
  const line = body.split("\r\n").find((l) => l.startsWith("Device: "))!;
  assert.equal(line.length, "Device: ".length + 120);
});

test("mailto is properly encoded and round-trips", () => {
  const whatHappened = `Couldn't save "Emma & Co" photo #3 — 100% sure? a=b&c=d`;
  const mailto = buildHelpMailto({
    sessionToken: TOKEN,
    bookName: "Little Artist",
    babyName: "Zoë & Max",
    whatHappened,
    now: NOW,
  });
  // No raw spaces, newlines, quotes, or query-breaking characters in the URL itself.
  assert.ok(!/[ \r\n"<>]/.test(mailto), "no raw whitespace or quotes");
  assert.equal(mailto.split("?").length, 2, "only one ? (the query start)");
  assert.equal(mailto.split("&").length, 2, "only subject and body are separated by &");
  const { protocol, to, subject, body } = parse(mailto);
  assert.equal(protocol, "mailto:");
  assert.equal(to, HELP_EMAIL);
  assert.equal(subject, "Photo Lab help");
  assert.ok(body.includes(`What happened: ${whatHappened}`));
  assert.ok(body.includes("Baby: Zoë & Max"));
  // Line breaks are CRLF, as RFC 6068 asks for.
  assert.ok(mailto.includes("%0D%0A"));
});

test("newlines inside caller-supplied text are flattened so lines can't be forged", () => {
  const body = buildHelpBody({
    whatHappened: "oops\r\nBook reference: FORGED",
    babyName: "Emma\nTime: fake",
    now: NOW,
  });
  const lines = body.split("\r\n");
  assert.equal(lines.filter((l) => l.startsWith("Book reference")).length, 0);
  assert.equal(lines.filter((l) => l.startsWith("Time: ")).length, 1);
});
