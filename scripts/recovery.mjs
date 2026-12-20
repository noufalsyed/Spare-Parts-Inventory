import pg from "pg";
import fs from "node:fs";
import { snapshot, restore, validate } from "./snapshot.mjs";
const [op, path, confirm] = process.argv.slice(2);
fs.mkdirSync("backups", { recursive: true, mode: 0o700 });
if (op === "history") {
  console.log(fs.readdirSync("backups"));
  process.exit();
}
const file = path && JSON.parse(fs.readFileSync(path, "utf8"));
if (file) console.table(validate(file));
if (op === "preview" && file) process.exit();
if (!process.env.DATABASE_URL || !["backup", "restore"].includes(op))
  throw Error(
    "Set DATABASE_URL and use backup, preview FILE, history or restore FILE CONFIRM",
  );
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: true },
});
await db.connect();
try {
  const before = await snapshot(db);
  const name = "backups/" + op + "-" + Date.now() + ".backup";
  fs.writeFileSync(name, JSON.stringify(before), { flag: "wx", mode: 0o600 });
  console.log("Saved", name);
  if (op === "restore") {
    if (confirm !== "CONFIRM") throw Error("Preview first and append CONFIRM");
    await restore(db, file);
    console.log("Restored");
  }
} finally {
  await db.end();
}
