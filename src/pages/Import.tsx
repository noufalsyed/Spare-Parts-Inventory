import { useState } from "react";
import Table, { excel } from "../components/Table";
import { today } from "../services/db";
export const headers = [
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
const formats = {
  Migration: headers,
  Product: ["part", "item", "brand", "rack", "unit", "qty", "day"],
  Receive: [
    "part",
    "qty",
    "day",
    "request",
    "supplier",
    "PO",
    "delivery",
    "invoice",
    "remarks",
  ],
  Request: ["part", "qty", "supplier", "expected", "remarks"],
  D365: ["part", "qty", "day"],
};
export default function Import({ products, post }: any) {
  const [mode, M] = useState("Migration"),
    [grid, G] = useState<any[]>([]),
    [row, R] = useState(0),
    [map, A] = useState<number[]>([]),
    [filename, F] = useState(""),
    [day, D] = useState(today()),
    [ref, B] = useState("2026-10-25");
  const fields: string[] = formats[mode],
    initial = mode === "Migration";
  async function load(file: File) {
    G([]);
    try {
      const X = await import("@e965/xlsx"),
        book = X.read(await file.arrayBuffer(), { cellFormula: true });
      if (
        initial &&
        (book.SheetNames.length !== 1 || book.SheetNames[0] !== "2026")
      )
        throw Error("Expected one worksheet named 2026");
      const rows: any[] = X.utils.sheet_to_json(
        book.Sheets[book.SheetNames[0]],
        { header: 1, raw: false, defval: null, blankrows: true },
      );
      if (!rows.length) throw Error("Empty workbook");
      R(
        Math.max(
          0,
          rows.findIndex((r) =>
            r.some((v) => /^part( num)?$/i.test(v?.trim())),
          ),
        ),
      );
      G(rows);
      F(file.name);
      A(fields.map((_, i) => i));
    } catch (e) {
      alert(e.message);
    }
  }
  const seen = new Set(),
    key = (v) =>
      String(v ?? "")
        .trim()
        .toLowerCase();
  const lines = grid
    .slice(row + 1)
    .map((r, i) => {
      const v = map.map((j) => r[j] ?? null),
        source = Object.fromEntries(fields.map((f, i) => [f, v[i]]));
      const x: any = initial
        ? {
            source,
            serial: v[0],
            brand: v[1],
            part: v[2],
            item: v[3],
            rack: v[4],
            qty: v[7],
            d365: v[8],
            remarks: v[13],
            day,
            reference: ref,
          }
        : source;
      const errors = [],
        warnings = [];
      if (r.every((c) => !key(c))) return null;
      const p = key(x.part),
        exists = products.some((t) => key(t.part) === p);
      if (
        !p ||
        seen.has(p) ||
        exists === ["Migration", "Product"].includes(mode)
      )
        errors.push("Missing, duplicate or unknown part");
      seen.add(p);
      if (
        ["Migration", "Product"].includes(mode) &&
        (!key(x.brand) || !key(x.item))
      )
        errors.push("Brand and item required");
      if (!initial && (!key(x.qty) || !Number.isFinite(Number(x.qty))))
        errors.push("Check quantity");
      if (initial) {
        for (const j of [5, 6, 7, 8, 9, 11, 12])
          if (key(v[j]) && !Number.isFinite(Number(v[j])))
            errors.push("Check " + fields[j]);
        if (!key(x.rack)) warnings.push("Missing rack");
        if (!key(x.qty)) warnings.push("Unknown closing");
        else if (+x.qty === 0) warnings.push("Zero closing");
        if (
          [7, 8, 9].every((j) => key(v[j])) &&
          Math.abs(v[8] - v[7] - v[9]) > 1e-8
        )
          warnings.push("Discrepancy mismatch");
        if (
          [5, 6, 7].every((j) => key(v[j])) &&
          Math.abs(v[5] - v[6] - v[7]) > 1e-8
        )
          warnings.push("Closing mismatch");
      }
      return {
        x,
        preview: {
          row: i + row + 2,
          errors: errors.join(", "),
          warnings: warnings.join(", "),
          ...source,
        },
      };
    })
    .filter(Boolean);
  const rows = lines.map((l) => l.preview),
    bad = rows.filter((r) => r.errors),
    brands = new Set(lines.map((l) => l.x.brand)).size;
  return (
    <>
      <section>
        <div className="bar">
          <select
            value={mode}
            onChange={(e) => {
              M(e.target.value);
              G([]);
            }}
          >
            {Object.keys(formats).map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <button
            onClick={() =>
              excel(
                [Object.fromEntries(fields.map((f) => [f, null]))],
                mode,
                initial ? "2026" : "Data",
              )
            }
          >
            Template
          </button>
          <input
            key={mode}
            type="file"
            accept=".xls,.xlsx"
            onChange={(e) => e.target.files[0] && load(e.target.files[0])}
          />
        </div>
        <p>
          Use text part numbers, unformatted decimal quantities and YYYY-MM-DD
          dates. Check every mapping. Products default to pcs during migration.
        </p>
        {!!grid.length && (
          <>
            <div className="form">
              <label>
                Header row
                <input
                  type="number"
                  min="1"
                  max={grid.length}
                  value={row + 1}
                  onChange={(e) => R(+e.target.value - 1)}
                />
              </label>
              {initial && (
                <>
                  <label>
                    Approved baseline date
                    <input
                      type="date"
                      value={day}
                      onChange={(e) => D(e.target.value)}
                    />
                  </label>
                  <label>
                    D365 reference
                    <input
                      type="date"
                      value={ref}
                      onChange={(e) => B(e.target.value)}
                    />
                  </label>
                </>
              )}
              {fields.map((f, i) => (
                <label key={f}>
                  {f}
                  <select
                    value={map[i]}
                    onChange={(e) =>
                      A(map.map((n, j) => (i === j ? +e.target.value : n)))
                    }
                  >
                    {grid[row]?.map((v, j) => (
                      <option key={j} value={j}>
                        {j + 1} · {v}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p>
              {bad.length} errors · {rows.length} rows{" "}
              {initial &&
                "· " +
                  brands +
                  " brands · " +
                  rows.filter((r) => r.warnings.includes("Missing")).length +
                  " missing racks · " +
                  rows.filter((r) => r.warnings.includes("Zero")).length +
                  " zero balances"}
            </p>
            <button
              disabled={
                !rows.length ||
                !!bad.length ||
                new Set(map).size !== fields.length ||
                (initial &&
                  (rows.length !== 648 || brands !== 15 || !day || !ref))
              }
              onClick={async () => {
                if (
                  confirm("Approve these values and post the entire batch?") &&
                  (await post(
                    mode,
                    lines.map((l) => l.x),
                    { filename },
                  ))
                )
                  G([]);
              }}
            >
              Approve & import
            </button>
          </>
        )}
      </section>
      {!!bad.length && <Table title="Failed rows" rows={bad} />}
      <Table title="Validation" rows={rows} />
    </>
  );
}
