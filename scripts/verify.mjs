import * as X from "@e965/xlsx";
import { readFileSync } from "node:fs";
const [book, backup] = process.argv.slice(2);
const wb = X.read(readFileSync(book));
const rows = X.utils.sheet_to_json(wb.Sheets["2026"], {
  header: 1,
  raw: false,
  defval: null,
  blankrows: true,
});
const header = rows.findIndex((r) =>
  r.some((v) => /^part num$/i.test(v?.trim())),
);
if (header < 0) throw Error("Cannot locate Part Num header");
const records = rows
  .slice(header + 1)
  .filter((r) => r.some((v) => String(v ?? "").trim()));
const issues = [],
  brands = new Set(),
  seen = new Set();
const numeric = [5, 6, 7, 8, 9, 11, 12];
const missing = (v) => !String(v ?? "").trim();
function totals(rs) {
  return numeric.map((i) => ({
    column: rows[header][i],
    present: rs.filter((r) => !missing(r[i])).length,
    total: rs.reduce((s, r) => s + Number(r[i]), 0),
  }));
}
for (const r of records) {
  const p = r[2],
    key = p?.toLowerCase().trim();
  if (!key || seen.has(key)) issues.push([p, "missing or duplicate number"]);
  seen.add(key);
  brands.add(r[1]);
  if (missing(r[4])) issues.push([p, "missing rack"]);
  if (!missing(r[7]) && +r[7] === 0) issues.push([p, "zero closing"]);
  for (const [i, j, k] of [
    [5, 6, 7],
    [8, 7, 9],
  ])
    if (
      [i, j, k].every((n) => !missing(r[n])) &&
      Math.abs(r[i] - r[j] - r[k]) > 1e-8
    )
      issues.push([p, "formula mismatch " + rows[header][k]]);
}
console.log(records.length, brands, totals(records));
console.table(issues);
if (backup) {
  const data = JSON.parse(readFileSync(backup, "utf8"));
  const headers = [
    "S.N.",
    "Brand",
    "Part Num",
    "Item Name",
    "LOCATION",
    "Physical Opening stock as of 08 Dec-2026",
    "Consumption on DEC 2026",
    "Physical Clossing stock as of 30 DEC-2026",
    "D365 ON-HAND STOCK 25, Oct 2026",
    "Discrepancy",
    "Status",
    "RECEIVED 2026",
    "Requested 2026",
    "Remark",
  ];
  const imported = data.originals.map((o) => headers.map((k) => o.source[k]));
  console.log("Imported", imported.length, totals(imported));
  const equal =
    JSON.stringify(
      records.map((r) => JSON.stringify(r.slice(0, 14))).sort(),
    ) === JSON.stringify(imported.map((r) => JSON.stringify(r)).sort());
  if (!equal)
    throw Error("Source snapshot differs. Inspect mappings and values.");
  console.log("All 14 displayed columns match");
}
