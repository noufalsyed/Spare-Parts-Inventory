import { createHash } from "node:crypto";
const tables =
  "profiles directory products batches originals balances requests proposals ledger reconciliation settings periods audit".split(
    " ",
  );
const digest = (data) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");
export async function snapshot(db) {
  await db.query("begin isolation level repeatable read read only");
  try {
    const data = {};
    for (const t of tables)
      data[t] = (
        await db.query(
          "select coalesce(json_agg(t),'[]')::text as content from " + t + " t",
        )
      ).rows[0].content;
    await db.query("commit");
    return {
      version: 1,
      date: new Date().toISOString(),
      checksum: digest(data),
      data,
    };
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
export function validate(file) {
  if (file.version !== 1 || digest(file.data) !== file.checksum)
    throw Error("Invalid backup or checksum");
  return Object.fromEntries(
    tables.map((t) => {
      const a = JSON.parse(file.data[t]);
      if (!Array.isArray(a)) throw Error(t);
      return [t, a.length];
    }),
  );
}
export async function restore(db, file) {
  validate(file);
  await db.query("begin");
  try {
    await db.query(
      "lock table " + tables.join(",") + " in access exclusive mode",
    );
    for (const t of tables)
      if (
        t !== "settings" &&
        (await db.query("select 1 from " + t + " limit 1")).rows.length
      )
        throw Error("Restore only into a fresh migrated database");
    for (const t of tables.slice(0, -1))
      await db.query("alter table " + t + " disable trigger changes");
    await db.query("delete from settings");
    for (const t of tables)
      await db.query(
        "insert into " +
          t +
          " overriding system value select * from json_populate_recordset(null::" +
          t +
          ",$1::json)",
        [file.data[t]],
      );
    for (const t of tables.slice(0, -1))
      await db.query("alter table " + t + " enable trigger changes");
    await db.query(
      "select setval(pg_get_serial_sequence('audit','id'),coalesce(max(id),0)+1,false) from audit",
    );
    const mismatch = await db.query(
      "select product from balances b where stock is distinct from (select sum(closing-coalesce(prior,0)) from ledger l where l.product=b.product)",
    );
    if (mismatch.rows.length) throw Error("Balance mismatch");
    await db.query("commit");
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
