import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { group, sum } from "../lib/reports";
import { today } from "../services/db";
import Table from "../components/Table";
export default function Dashboard({ parts, events, data, admin, orders }: any) {
  const issues = events.filter((l) => l.kind === "Issue"),
    receipts = events.filter((l) => l.kind === "Receive"),
    monthly = Array.from(new Set<string>(events.map((l) => l.month)))
      .sort()
      .map((name) => ({
        name,
        issued: sum(issues.filter((l) => l.month === name)),
        received: sum(receipts.filter((l) => l.month === name)),
      }));
  const stats = {
    "Active parts": parts.length,
    "Available units": sum(parts, "stock"),
    "Low stock": parts.filter((p) => p.availability === "Low stock").length,
    "Out of stock": parts.filter((p) => p.stock === 0).length,
    "In stock": parts.filter((p) => p.availability === "In stock").length,
    "Issued today": sum(issues.filter((l) => l.day === today())),
    "Issued this month": sum(
      issues.filter((l) => l.month === today().slice(0, 7)),
    ),
    Issued: sum(issues),
    ...(admin
      ? {
          Received: sum(receipts),
          "Open requests": orders.filter((r) => r.pending && !r.cancelled)
            .length,
          Damaged: sum(
            events.filter(
              (l) => l.kind.includes("damage") || l.kind === "Damage",
            ),
          ),
          Returned: sum(events.filter((l) => l.kind === "Return")),
          "D365 differences": parts.filter((p) => p.difference).length,
          "No rack": parts.filter((p) => !p.rack).length,
          "Active staff": data.profiles.filter(
            (p) => p?.active && p?.role === "store",
          ).length,
        }
      : {}),
  };
  const charts = {
    "Monthly movements": monthly,
    "Daily consumption": group(issues, "day").sort((a, b) =>
      String(a.name ?? "").localeCompare(String(b.name ?? "")),
    ),
    "Stock by brand": group(parts, "brand", "stock"),
    "Site consumption": group(issues, "site"),
    "Top parts": group(issues, "part").slice(0, 10),
    Availability: group(
      parts.map((p) => ({ ...p, qty: 1 })),
      "availability",
    ),
    "D365 comparison": group(
      parts.map((p) => ({ ...p, qty: 1 })),
      "status",
    ),
    "Issues by operator": group(issues, "username"),
  };
  return (
    <>
      <div className="metrics">
        {Object.entries(stats).map(([key, v]) => (
          <article key={key}>
            {key}
            <strong>{Number(v ?? 0).toLocaleString()}</strong>
          </article>
        ))}
      </div>
      {admin && (
        <div className="charts">
          {Object.entries(charts).map(([name, rows], i) => (
            <section key={name}>
              <h3>{name}</h3>
              {!rows.length ? (
                <p>No data in this selection</p>
              ) : (
                <ResponsiveContainer width="100%" height={205}>
                  <BarChart data={rows as any}>
                    <CartesianGrid vertical={false} stroke="#edf1f5" />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis width={45} fontSize={11} />
                    <Tooltip />
                    <Bar
                      dataKey={i ? "value" : "issued"}
                      fill="#0c958c"
                      radius={4}
                    />
                    {!i && <Bar dataKey="received" fill="#23466a" radius={4} />}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </section>
          ))}
        </div>
      )}
      <Table
        title="Latest movements"
        rows={events.slice(0, 10)}
        download={admin}
      />
    </>
  );
}
