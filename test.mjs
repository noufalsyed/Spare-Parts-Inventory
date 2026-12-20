import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite(),
  admin = crypto.randomUUID(),
  staff = crypto.randomUUID();
const bootstrap = `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;set app.uid='${admin}';insert into auth.users values('${admin}'),('${staff}');`;
await db.exec(bootstrap);
await db.exec(readFileSync("supabase/migrations/001.sql", "utf8"));
await db.exec(
  `insert into profiles(id,username,full_name,employee,role) values('${admin}','a','a','1','admin'),('${staff}' ,'s','s','2','store');set role authenticated;`,
);
const post = (op, x, id = crypto.randomUUID()) =>
  db.query("select post($1,$2,$3,$4)", [
    id,
    op,
    JSON.stringify([x]),
    JSON.stringify({ site: "Test", job: "01" }),
  ]);
const part = "001-/a",
  stock = async () =>
    Number((await db.query("select stock from balances")).rows[0].stock);
await post("Site", { name: "Test" });
await post("Migration", {
  part,
  brand: "Test",
  item: "Temporary test fixture",
  qty: 5,
  source: { received: 30 },
});
assert.equal(await stock(), 5);
await post("Receive", { part, qty: 2 });
await post("D365", { part, qty: 8, day: "2025-01-01" });
await db.exec("set app.uid='" + staff + "'");
await assert.rejects(post("Receive", { part, qty: 2 }), /Access denied/);
await assert.rejects(db.exec("update balances set stock=200"));
const id = crypto.randomUUID();
for (let i = 0; i < 2; i++) await post("Issue", { part, qty: 4 }, id);
assert.equal(await stock(), 3);
await assert.rejects(post("Issue", { part, qty: 4 }), /insufficient/);
await assert.rejects(post("Issue", { part, qty: 0.5 }), /Invalid quantity/);
await post("Propose", {
  part,
  kind: "Return",
  qty: 1,
  original: id,
  reason: "unused",
});
await db.exec("set app.uid='" + admin + "'");
await post("Approve", (await db.query("select id from proposals")).rows[0]);
assert.equal(await stock(), 4);
console.log("Ledger and role tests passed");

import { snapshot, restore, validate } from "./scripts/snapshot.mjs";
await post("Request", { part, qty: 5 });
const request = (await db.query("select id from requests")).rows[0].id;
await post("Receive", { part, qty: 2, request });
await assert.rejects(post("Receive", { part, qty: 4, request }));
assert.equal(await stock(), 6);
await post("Issue", { part, qty: 2 });
await assert.rejects(post("Opening", { part, qty: 999 }));
await assert.rejects(
  db.query("select post($1,$2,$3,$4)", [
    crypto.randomUUID(),
    "Issue",
    JSON.stringify([
      { part, qty: 1 },
      { part: "missing", qty: 1 },
    ]),
    JSON.stringify({ site: "Test", job: "A" }),
  ]),
);
assert.equal(await stock(), 4);
await db.exec("reset role");
const file = await snapshot(db);
assert.equal(validate(file).products, 1);
assert.throws(() => validate({ ...file, checksum: "wrong" }));
const fresh = new PGlite();
await fresh.exec(bootstrap);
await fresh.exec(readFileSync("supabase/migrations/001.sql", "utf8"));
await restore(fresh, file);
assert.equal(
  Number((await fresh.query("select stock from balances")).rows[0].stock),
  4,
);
await assert.rejects(restore(fresh, file), /fresh/);
await fresh.close();
await db.close();
console.log("Recovery tests passed");
import * as X from "@e965/xlsx";
for (const bookType of ["xls", "xlsx"]) {
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(
    wb,
    X.utils.aoa_to_sheet([["001-/a", null, 0]]),
    "2026",
  );
  const loaded = X.read(X.write(wb, { type: "buffer", bookType }));
  assert.deepEqual(
    X.utils.sheet_to_json(loaded.Sheets["2026"], { header: 1, defval: null }),
    [["001-/a", null, 0]],
  );
}
console.log("Excel round trips passed");
