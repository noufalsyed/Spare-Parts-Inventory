import { useState } from "react";
import { today } from "../services/db";
export const show = (v: any) =>
  v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
export async function excel(rows: any[], name: string, sheet = "Data") {
  const X = await import("@e965/xlsx"),
    book = X.utils.book_new();
  X.utils.book_append_sheet(
    book,
    X.utils.json_to_sheet(
      rows.map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([k, v]) => [
            k,
            typeof v === "object" && v !== null ? show(v) : v,
          ]),
        ),
      ),
    ),
    sheet,
  );
  X.writeFile(book, name + "-" + today() + ".xlsx");
}
export default function Table({
  rows,
  actions,
  title = "Records",
  download = true,
  directory = false,
}: any) {
  const [page, P] = useState(0),
    [sort, S] = useState(""),
    [desc, D] = useState(false),
    [hide, H] = useState<string[]>([]),
    [query, Q] = useState("");
  const keys = Array.from(new Set<string>(rows.flatMap(Object.keys))),
    cols = keys.filter((k) => !hide.includes(k));
  const filtered = rows
    .filter((r: any) => show(r).toLowerCase().includes(query.toLowerCase()))
    .sort((a: any, b: any) =>
      sort
        ? (desc ? -1 : 1) *
          show(a[sort]).localeCompare(show(b[sort]), "en", { numeric: true })
        : 0,
    );
  const start =
    Math.min(page, Math.max(0, Math.ceil(filtered.length / 25) - 1)) * 25;
  return (
    <section className={directory ? "user-list" : undefined}>
      <div className="bar controls">
        <h3>
          {title} · {filtered.length}
        </h3>
        <input
          placeholder={directory ? "Search users" : "Filter rows"}
          value={query}
          onChange={(e) => {
            Q(e.target.value);
            P(0);
          }}
        />
        <details>
          <summary>Columns</summary>
          <div className="popup">
            {keys.map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={cols.includes(k)}
                  onChange={() =>
                    H(
                      cols.includes(k)
                        ? [...hide, k]
                        : hide.filter((c) => c !== k),
                    )
                  }
                />
                {k}
              </label>
            ))}
          </div>
        </details>
        {download && (
          <button onClick={() => excel(filtered, title)}>Excel</button>
        )}
        <button className="soft" onClick={() => print()}>
          Print
        </button>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {actions && !directory && <th />}
              {cols.map((k) => (
                <th
                  key={k}
                  onClick={() => {
                    S(k);
                    D(sort === k && !desc);
                  }}
                >
                  {k}
                  {sort === k ? (desc ? " ↓" : " ↑") : ""}
                </th>
              ))}
              {directory && actions && <th className="controls">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((r: any, i: number) => (
              <tr
                key={i}
                className={i < start || i >= start + 25 ? "paper" : ""}
              >
                {actions && !directory && <td>{actions(r)}</td>}
                {cols.map((k) => (
                  <td key={k} data-label={k}>
                    <span
                      className={
                        directory && k === "Status"
                          ? "account-status " + r[k]
                          : k === "availability"
                            ? String(r[k] ?? "").split(" ")[0]
                            : ""
                      }
                    >
                      {show(r[k])}
                    </span>
                  </td>
                ))}
                {directory && actions && (
                  <td className="controls" data-label="Actions">
                    {actions(r)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!filtered.length && <p>No records to display.</p>}
      {(!directory || filtered.length > 25) && (
        <div className="bar controls">
          <button disabled={!start} onClick={() => P(start / 25 - 1)}>
            Previous
          </button>
          {start / 25 + 1}
          <button
            disabled={start + 25 >= filtered.length}
            onClick={() => P(start / 25 + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
