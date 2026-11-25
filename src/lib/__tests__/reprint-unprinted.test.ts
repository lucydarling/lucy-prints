import { test, before } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

// The upload route reads Supabase and KV env at import time, so set a fake
// Supabase project and drop any KV creds BEFORE the route is imported. No
// request ever leaves the process: supabaseAdmin is replaced by a recorder.
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;

type Call = { table: string; op: string };
const calls: Call[] = [];
const storageUploads: string[] = [];
let printedItems: Array<{ kind: string; item_key: string; generation: number | null }> = [];

/** Chainable, awaitable stand-in for a Supabase query builder. */
function builder(table: string, op = "select"): unknown {
  const result = () => {
    if (table === "print_order_items") return { data: printedItems, error: null };
    if (table === "sessions") return { data: { id: "session-1", book_theme: "little_camper" }, error: null };
    if (table === "print_reprints" && op === "select") return { data: null, error: null };
    return { data: null, error: null };
  };
  const proxy: unknown = new Proxy(() => undefined, {
    get(_t, prop) {
      if (prop === "then") {
        return (resolve: (v: unknown) => unknown) => resolve(result());
      }
      if (prop === "insert" || prop === "update" || prop === "upsert" || prop === "delete") {
        return () => {
          calls.push({ table, op: String(prop) });
          return builder(table, String(prop));
        };
      }
      if (prop === "maybeSingle" || prop === "single") return async () => result();
      return () => proxy; // select / eq / neq / order / limit ...
    },
  });
  return proxy;
}

let POST: (req: NextRequest) => Promise<Response>;
let firstSlotKey: string;
let jpeg: Buffer;

before(async () => {
  const { supabaseAdmin } = await import("@/lib/supabase-server");
  const client = supabaseAdmin as unknown as Record<string, unknown>;
  client.from = (table: string) => {
    calls.push({ table, op: "from" });
    return builder(table);
  };
  Object.defineProperty(client, "storage", {
    configurable: true,
    value: {
      from: () => ({
        upload: async (path: string) => {
          storageUploads.push(path);
          return { error: null };
        },
      }),
    },
  });

  ({ POST } = await import("@/app/api/photos/upload/route"));
  const { getSlots } = await import("@/lib/photo-slots");
  firstSlotKey = getSlots("little_camper")[0].key;

  // A real, decodable image big enough to pass the print-size check.
  const sharp = (await import("sharp")).default;
  jpeg = await sharp({ create: { width: 1800, height: 1800, channels: 3, background: "#cccccc" } }).jpeg().toBuffer();
});

const reset = () => {
  calls.length = 0;
  storageUploads.length = 0;
  printedItems = [];
};

const reprintUpload = (slotKey: string) => {
  const form = new FormData();
  form.set("sessionToken", "token-1");
  form.set("slotKey", slotKey);
  form.set("reprint", "true");
  form.set("image", new File([new Uint8Array(jpeg)], "photo.jpg", { type: "image/jpeg" }));
  return POST(new NextRequest("http://x/api/photos/upload", { method: "POST", body: form }));
};

const writes = () => calls.filter((c) => ["insert", "update", "upsert", "delete"].includes(c.op) && c.table !== "sessions");

test("a reprint upload for a slot that was never printed is refused: no file, no reprint draft, no order item", async () => {
  reset(); // print_order_items is empty: nothing has been printed
  const res = await reprintUpload(firstSlotKey);

  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(String(body.error), /already been printed/);

  assert.deepEqual(storageUploads, [], "nothing was stored");
  assert.deepEqual(writes(), [], "no print_reprints, print_order_items or session_photos write");
  assert.equal(calls.some((c) => c.table === "print_reprints"), false, "print_reprints was never touched");
});

test("a reprint for a different slot than the printed one is refused too", async () => {
  reset();
  printedItems = [{ kind: "slot", item_key: "some_other_slot", generation: 1 }];
  const res = await reprintUpload(firstSlotKey);

  assert.equal(res.status, 400);
  assert.deepEqual(storageUploads, []);
  assert.deepEqual(writes(), []);
});

test("control: a reprint for a slot that WAS printed is accepted and stored as a pending reprint", async () => {
  reset();
  printedItems = [{ kind: "slot", item_key: firstSlotKey, generation: 1 }];
  const res = await reprintUpload(firstSlotKey);

  assert.equal(res.status, 200);
  assert.equal(storageUploads.length, 1);
  assert.match(storageUploads[0], /^session-1\/reprints\//, "stored on its own reprint path, never the live slot's file");
  assert.deepEqual(
    writes().filter((c) => c.table === "print_reprints").map((c) => c.op),
    ["insert"]
  );
  assert.equal(writes().some((c) => c.table === "session_photos" || c.table === "print_order_items"), false);
});
