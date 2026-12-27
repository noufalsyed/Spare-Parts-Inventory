import UserList from "./components/UserList";
import { Button } from "./components/ui/button";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Boxes, Menu, ScanLine, Bell, LogOut, Search, Eye, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { db, today, tables, read, accounts } from "./services/db";
import { derive, group, period } from "./lib/reports";
import Table, { excel } from "./components/Table";
import Dashboard from "./pages/Dashboard";
import Import from "./pages/Import";
import Scan from "./components/Scan";
import "./style.css";
const root = createRoot(document.getElementById("root"));
class Boundary extends React.Component<any, any> {
  state = { error: "" };
  static getDerivedStateFromError(e) {
    return { error: e?.message || String(e) };
  }
  render() {
    if (this.state.error)
      return (
        <section style={{ margin: 24 }}>
          <h1>Something went wrong</h1>
          <p role="alert">{this.state.error}</p>
          <Button onClick={() => location.reload()}>Reload</Button>{" "}
          <Button
            className="soft"
            onClick={async () => {
              await db?.auth.signOut();
              location.reload();
            }}
          >
            Sign out
          </Button>
        </section>
      );
    return this.props.children;
  }
}
const values = (e) => Object.fromEntries(new FormData(e.currentTarget));
function App() {
  const [session, S] = useState<any>(),
    [role, R] = useState(location.pathname === "/admin" ? "admin" : "store"),
    [msg, M] = useState("");
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, s) => S(s));
    return () => data.subscription.unsubscribe();
  }, []);
  async function login(e) {
    e.preventDefault();
    const x = values(e);
    sessionStorage.portal = role;
    M("Signing in…");
    const { error } = await db.auth.signInWithPassword({
      email: String(x.username).toLowerCase().trim() + "@jubail.invalid",
      password: String(x.password),
    });
    M(error?.message || "");
  }
  if (session) return <Workspace key={session.user.id} user={session.user} />;
  return (
    <div className="login">
      <section>
        <Boxes size={40} />
        <h1>Jubail Workshop</h1>
        <p>Spare parts inventory</p>
        <div className="bar">
          {["store", "admin"].map((r) => (
            <Button
              key={r}
              className={role === r ? "" : "soft"}
              onClick={() => R(r)}
            >
              {r === "store" ? "Store person" : "Admin"}
            </Button>
          ))}
        </div>
        <form onSubmit={login}>
          <label>
            Username
            <input name="username" required />
          </label>
          <label>
            Password
            <input type="password" name="password" required />
          </label>
          <Button>Sign in</Button>
        </form>
        {msg}
      </section>
    </div>
  );
}
function Workspace({ user }) {
  const [data, Set] = useState<any>(),
    [page, P] = useState("Dashboard"),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [collapsed, C] = useState(innerWidth <= 900),
    [search, Q] = useState(""),
    [scan, Camera] = useState(false),
    [cart, Cart] = useState<any[]>([]),
    [part, Pick] = useState(""),
    [edit, E] = useState<any>({}),
    [filters, F] = useState<any>({}),
    [review, V] = useState<any>(),
    [voucher, W] = useState(""),
    [report, T] = useState("Period"),
    [size, Z] = useState(65),
    [logs, L] = useState([]),
    [users, U] = useState([]),
    [kind, K] = useState("Return"),
    [view, View] = useState<any>(null);
  const lock = useRef(false),
    refreshing = useRef(false),
    generation = useRef(0);
  async function refresh() {
    if (refreshing.current) return;
    refreshing.current = true;
    const n = ++generation.current;
    try {
      const settled = await Promise.race([
        Promise.allSettled(tables.map(read)),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(Error("Data load timed out after 25s. Tap Retry.")),
            25000,
          ),
        ),
      ]);
      const d: any = {},
        failed: string[] = [];
      tables.forEach((k, i) => {
        const r = settled[i];
        if (r.status === "fulfilled") d[k] = r.value || [];
        else {
          d[k] = [];
          failed.push(r.reason?.message || k + " failed to load");
        }
      });
      let me = (d.profiles || []).find(
        (p) => p && String(p.id).toLowerCase() === String(user.id).toLowerCase(),
      );
      if (!me) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          const { data: own, error } = await db
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .abortSignal(controller.signal)
            .maybeSingle();
          if (error) failed.push("profiles: " + error.message);
          me = own || undefined;
        } catch (e) {
          failed.push(
            "profiles: " +
              (controller.signal.aborted ? "timed out after 15s" : e.message),
          );
        } finally {
          clearTimeout(timer);
        }
        if (me) d.profiles = [...(d.profiles || []), me];
      }
      if (n < generation.current - 2) return;
      if (!me) {
        M(
          "Profile not found for this account. " +
            (failed.length ? failed.join(" · ") : "Ask admin to check the user profile in Supabase."),
        );
        return;
      }
      if (!me.active) {
        M("Account disabled. Ask admin to enable this user.");
        await db.auth.signOut();
        return;
      }
      sessionStorage.portal = me.role;
      Set({ ...d, me });
      M(failed.length ? "Some data could not load: " + failed.join(" · ") : "");
    } catch (e) {
      M(e.message);
    } finally {
      refreshing.current = false;
    }
  }
  useEffect(() => {
    refresh();
    let timer;
    const channel = db
      .channel("workshop")
      .on("postgres_changes", { event: "*", schema: "public" }, () => {
        clearTimeout(timer);
        timer = setTimeout(refresh, 500);
      })
      .subscribe();
    const poll = setInterval(refresh, 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      db.removeChannel(channel);
    };
  }, []);
  useEffect(() => {
    const mq = matchMedia("(max-width: 900px)"),
      sync = () => C(mq.matches);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (page === "Audit")
      read("audit")
        .then(L)
        .catch((e) => M(e.message));
    if (page === "Users")
      accounts()
        .then(U)
        .catch(() => M("Account service requires Netlify Functions"));
  }, [page]);
  function go(name) {
    P(name);
    E({});
    Q("");
    F({});
    M("");
    V(null);
    View(null);
    W("");
    Pick("");
    if (innerWidth < 800) C(true);
    window.scrollTo(0, 0);
  }
  async function post(op, lines, info: any = {}) {
    if (lock.current) return false;
    lock.current = true;
    B(true);
    M("");
    const key = "pending-" + user.id;
    try {
      const payload = JSON.stringify({ op, lines, info }),
        hash = Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(payload),
            ),
          ),
        ).join("-");
      const prev = JSON.parse(localStorage.getItem(key) || "{}"),
        token = prev.hash === hash ? prev.token : crypto.randomUUID();
      localStorage.setItem(key, JSON.stringify({ hash, token }));
      const { error } = await db.rpc("post", { token, op, lines, info });
      if (error) throw error;
      localStorage.removeItem(key);
      await refresh();
      M("Saved · " + token);
      E({});
      if (op === "Issue") {
        Cart([]);
        V(null);
        W(token);
      }
      return true;
    } catch (e) {
      M(e.message);
      return false;
    } finally {
      lock.current = false;
      B(false);
      window.scrollTo(0, 0);
    }
  }
  if (!data || !data.me)
    return (
      <section>
        {msg || "Loading inventory…"}{" "}
        <Button onClick={() => refresh()}>Retry</Button>{" "}
        <Button className="soft" onClick={() => db.auth.signOut()}>
          Sign out
        </Button>
      </section>
    );
  const { me, directory, profiles, settings } = data,
    admin = me?.role === "admin",
    config = settings?.[0] ?? {
      company: "Jubail Workshop",
      heading: "Spare parts inventory",
    };
  const { inventory, events, join, orders } = derive(data);
  const active = inventory.filter((p) => p.active),
    alerts = active.filter((p) =>
      ["Low stock", "Out of stock"].includes(p.availability),
    );
  const find = (v) =>
    active.find(
      (p) =>
        p.qr === v || p.part.trim().toLowerCase() === v.trim().toLowerCase(),
    );
  const chosen = find(part);
  const nav = admin
    ? [
        "Dashboard",
        "Inventory",
        "Product",
        "Receive",
        "Issue",
        "Propose",
        "Approvals",
        "Request",
        "D365",
        "Alerts",
        "Site",
        "Brand",
        "Rack",
        "Labels",
        "Reports",
        "History",
        "Import",
        "Users",
        "Audit",
        "Backup",
        "Period",
        "Settings",
        "Password",
      ]
    : ["Dashboard", "Issue", "Inventory", "Propose", "History", "Password"];
  const titles = {
    Product: "New product",
    Receive: "Stock in",
    Issue: "Issue stock",
    Propose: "Returns & corrections",
    Request: "Stock requests",
    D365: "D365 reconciliation",
    Labels: "QR labels",
    Period: "Period locks",
    Import: "Excel import",
    Site: "Sites",
    Rack: "Rack locations",
    Brand: "Brands",
    Users: "User management",
    Backup: "Backup & recovery",
    History: admin ? "Stock out history" : "History",
  };
  const options = (k) =>
    directory.filter((d) => d.active && d.kind === k).map((d) => d.name);
  const match = (r, keys) =>
    keys.every((k) => !filters[k] || r[k] === filters[k]);
  const parts = inventory.filter(
    (p) =>
      ((page === "Inventory" && admin) || p.active) &&
      match(p, ["brand", "rack", "part", "availability", "status"]) &&
      [p.part, p.item, p.brand, p.rack, p.qr]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const from = filters.from || "0001-01-01",
    to = filters.to || "9999-12-31";
  const moves = events.filter(
    (l) =>
      l.day >= from &&
      l.day <= to &&
      parts.some((p) => p.id === l.product) &&
      match(l, ["site", "username"]),
  );
  const issues = moves.filter((m) => m.kind === "Issue"),
    selected = orders.filter((r) => parts.some((p) => r.product === p.id));
  // Empty optional issue fields read "Not provided" on screen, in Excel
  // exports and in printable reports (the table rows feed all three).
  const displayMove = (m) =>
    m.kind === "Issue"
      ? {
          ...m,
          site: m.site || "Not provided",
          job: m.job || "Not provided",
          remarks: m.remarks || "Not provided",
          issue_remarks: m.issue_remarks || "Not provided",
          rack: m.rack || "Not provided",
          brand: m.brand || "Not provided",
        }
      : m;
  const reports = {
    Period: period(parts, events, from, to),
    Inventory: parts,
    Original: data.originals
      .filter((o) => parts.some((p) => p.id === o.product))
      .map((o) => o.source),
    Ledger: moves.map(displayMove),
    Receipts: moves.filter((l) => l.kind === "Receive"),
    Issues: issues.map(displayMove),
    Monthly: group(issues, "month"),
    Annual: group(issues, "year"),
    Sites: group(issues, "site"),
    Jobs: group(issues, "job"),
    Brands: group(parts, "brand", "stock"),
    Racks: group(parts, "rack", "stock"),
    Reorder: parts.filter((p) => alerts.includes(p)),
    Low: parts.filter((p) => p.availability === "Low stock"),
    Empty: parts.filter((p) => p.stock === 0),
    Differences: parts.filter((p) => p.difference),
    Requests: selected,
    Damage: moves.filter((m) => /damage/i.test(m.kind)),
    Returns: moves.filter((m) => m.kind === "Return"),
    Adjustments: moves.filter((m) =>
      ["Loss", "Increase", "Decrease", "Reverse issue"].includes(m.kind),
    ),
    Activity: group(issues, "username"),
  };
  const labels = {
    part: "Part number",
    qty: "Quantity",
    job: "Job ref / SRN#",
    site: "Site name",
    remarks: "Remarks",
    day: "Effective date",
    original: "Original issue UUID",
    request: "Request UUID",
    minimum: "Minimum",
    active: "Active",
    locked: "Locked",
    employee: "Employee ID",
    full_name: "Full name",
    reason: kind === "New site" ? "New site name" : "Reason",
  };
  function field(spec: string) {
    const [key, type] = spec.replace("?", "").split(":"),
      optional = spec.includes("?");
    const list = {
      site: options("Site"),
      brand: options("Brand"),
      rack: options("Rack"),
      unit: ["pcs", "kg", "m", "L"],
      active: ["true", "false"],
      locked: ["true", "false"],
      kind: [
        "Return",
        "Issued damage",
        "Damage",
        "Loss",
        "Increase",
        "Decrease",
        "Reverse issue",
        "New site",
      ],
      request: orders
        .filter((r) => r.product === chosen?.id && r.pending && !r.cancelled)
        .map((r) => r.id),
    }[key];
    const attr = {
      name: key,
      required: !optional,
      defaultValue:
        edit[key] ??
        edit.details?.[key] ??
        (type === "date" && !optional ? today() : undefined),
    };
    return (
      <label key={key}>
        {labels[key] || key}
        {!optional && " *"}
        {optional && " (optional)"}
        {key === "part" && !["Product", "Edit"].includes(page) ? (
          <>
            <input
              required
              list="partlist"
              value={part}
              onChange={(e) => Pick(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
            />
            <input type="hidden" name="part" value={chosen?.part || ""} />
          </>
        ) : list && !["brand", "rack", "site", "request"].includes(key) ? (
          <select
            {...attr}
            onChange={(e) => key === "kind" && K(e.target.value)}
          >
            {list.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : (
          <>
            <input
              {...attr}
              list={list ? key + "list" : undefined}
              type={type || "text"}
              step="any"
              min={type === "number" && page !== "D365" ? 0 : undefined}
            />
            {list && (
              <datalist id={key + "list"}>
                {list.map((v) => (
                  <option value={v} key={v} />
                ))}
              </datalist>
            )}
          </>
        )}
      </label>
    );
  }
  const forms = {
    Product:
      "part item brand rack? unit qty:number day:date serial? description? minimum:number? maximum:number? reorder:number? image:url? remarks?",
    Edit: "part item brand rack? active serial? description? minimum:number? maximum:number? reorder:number? image:url? remarks?",
    Receive:
      "part qty:number day:date request? supplier? PO? delivery? invoice? remarks?",
    Request: "part qty:number expected:date? supplier? remarks?",
    D365: "part qty:number day:date",
    Propose:
      kind === "New site"
        ? "kind reason"
        : "kind part qty:number reason original?",
    Site: "name client? location? active",
    Brand: "name active",
    Rack: "name active",
    Settings: "company logo:url? heading minimum:number?",
    Period: "month:month locked reason?",
    Users: "username full_name employee password:password",
    Password: "password:password",
  };
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget,
      x: any = values(e);
    if (edit.id) x.id = edit.id;
    try {
      if ("part" in x && !x.part) throw Error("Select an active part");
      if (page === "Users") {
        await accounts(x);
        await refresh();
        M("Account created");
      } else if (page === "Password") {
        const { error } = await db.auth.updateUser({ password: x.password });
        if (error) throw error;
        M("Password changed");
      } else if (!(await post(page, [x]))) return;
      form.reset();
      Pick("");
      K("Return");
      if (page === "Edit") go("Inventory");
    } catch (e) {
      M(e.message);
    }
  }
  function openEdit(r) {
    if (page === "Inventory") go("Edit");
    E(r);
    window.scrollTo(0, 0);
  }
  function add(e) {
    e.preventDefault();
    const x: any = values(e);
    if (
      !chosen ||
      !+x.qty ||
      +x.qty > chosen.stock ||
      (chosen.unit === "pcs" && !Number.isInteger(+x.qty)) ||
      cart.some((r) => r.part === chosen.part)
    )
      return M("Choose a distinct part and a valid available quantity.");
    Cart([...cart, { ...x, part: chosen.part, item: chosen.item }]);
    Pick("");
    e.currentTarget.reset();
    M("");
  }
  const picker = (
    <>
      <Button type="button" className="soft" onClick={() => Camera(true)}>
        <ScanLine size={17} /> Scan QR
      </Button>
      {chosen && (
        <p>
          {chosen.item} · {chosen.brand} · Rack {chosen.rack || "—"} · Available{" "}
          <b>
            {chosen.stock ?? "Unknown"} {chosen.unit}
          </b>
        </p>
      )}
    </>
  );
  const table = (rows, actions?, title = page) => (
    <Table key={title} {...{ rows, actions, title, download: admin }} />
  );
  const viewAction = (r) =>
    r.kind === "Issue" ? (
      <Button
        type="button"
        className="soft"
        aria-label={"View stock out transaction " + r.batch}
        onClick={() => View(r.batch)}
      >
        <Eye size={16} /> View
      </Button>
    ) : null;
  const viewItems = view
    ? events.filter((e) => e.batch === view && e.kind === "Issue")
    : [];
  const viewHead = viewItems[0];
  const provided = (v) =>
    v === null || v === undefined || String(v).trim() === ""
      ? "Not provided"
      : v;
  const filteredPages = [
    "Inventory",
    "Dashboard",
    "Reports",
    "Labels",
    "History",
    "Alerts",
  ];
  return (
    <div className={collapsed ? "shell collapsed" : "shell"}>
      <aside>
        <h2>
          <Boxes /> {config.company}
        </h2>
        {nav.map((n) => (
          <Button
            key={n}
            className={n === page ? "selected" : ""}
            onClick={() => {
              go(n);
              if (n === "Settings") E(config);
              if (innerWidth <= 900) C(true);
            }}
          >
            {titles[n] || n}
          </Button>
        ))}
        <Button onClick={() => db.auth.signOut()}>
          <LogOut size={16} /> Sign out
        </Button>
      </aside>
      <main>
        <header>
          <Button className="soft" onClick={() => C(!collapsed)}>
            <Menu size={19} />
          </Button>
          <Search size={17} />
          <input
            placeholder="Find a part or scan QR"
            value={search}
            onChange={(e) => {
              if (!filteredPages.includes(page) || page === "Dashboard")
                go("Inventory");
              Q(e.target.value);
            }}
          />
          {admin && (
            <Button className="soft" onClick={() => go("Alerts")}>
              <Bell size={17} />
              {alerts.length}
            </Button>
          )}
          <b>{me.username}</b>
        </header>
        <div className="content">
          <div className="bar">
            {config.logo && <img src={config.logo} width="44" />}
            <div>
              <small>
                {config.heading} / {me.role}
              </small>
              <h1>{titles[page] || page}</h1>
            </div>
          </div>
          {msg && (
            <p role="alert" onClick={() => M("")}>
              {msg}
            </p>
          )}
          <datalist id="partlist">
            {active.map((p) => (
              <option value={p.part} key={p.id}>
                {p.item}
              </option>
            ))}
          </datalist>
          {scan && (
            <Scan
              done={(v) => {
                Camera(false);
                if (v) {
                  if (page === "Inventory") Q(v);
                  else Pick(v);
                }
              }}
            />
          )}
          <fieldset
            className={page === "Users" ? "accounts-page" : undefined}
            disabled={busy}
            key={page}
          >
            {filteredPages.includes(page) && (
              <details className="controls">
                <summary>Filters & dates</summary>
                <div className="form">
                  {Object.entries({
                    brand: options("Brand"),
                    rack: options("Rack"),
                    part: inventory.map((p) => p.part),
                    availability: [
                      "In stock",
                      "Low stock",
                      "Out of stock",
                      "Unknown",
                    ],
                    status: [
                      "Matched",
                      "D365 Stock Higher",
                      "Physical Stock Higher",
                      "Not Reconciled",
                    ],
                    ...(["Dashboard", "History", "Reports"].includes(page)
                      ? {
                          site: Array.from(
                            new Set([
                              ...options("Site"),
                              ...events.map((e) => e.site).filter(Boolean),
                            ]),
                          ),
                          username: profiles.map((p) => p.username),
                        }
                      : {}),
                  }).map(([k, list]) => (
                    <label key={k}>
                      {k}
                      <select
                        value={filters[k] || ""}
                        onChange={(e) => F({ ...filters, [k]: e.target.value })}
                      >
                        <option value="">All</option>
                        {list.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                  {["Dashboard", "History", "Reports"].includes(page) && (
                    <>
                      {["from", "to"].map((k) => (
                        <label key={k}>
                          {k}
                          <input
                            type="date"
                            value={filters[k] || ""}
                            onChange={(e) =>
                              F({ ...filters, [k]: e.target.value })
                            }
                          />
                        </label>
                      ))}
                      <label>
                        Month
                        <input
                          type="month"
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v)
                              F({ ...filters, from: v + "-01", to: v + "-31" });
                          }}
                        />
                      </label>
                      <label>
                        Year
                        <input
                          type="number"
                          onChange={(e) =>
                            F({
                              ...filters,
                              from: e.target.value + "-01-01",
                              to: e.target.value + "-12-31",
                            })
                          }
                        />
                      </label>
                    </>
                  )}
                  <Button onClick={() => F({})}>Reset filters</Button>
                </div>
              </details>
            )}
            {page === "Dashboard" && (
              <>
                <div className="bar">
                  <Button onClick={() => go("Issue")}>Issue stock</Button>
                  <Button className="soft" onClick={() => go("Inventory")}>
                    Browse parts
                  </Button>
                </div>
                <Dashboard
                  {...{ parts, events: moves, admin, data, orders: selected }}
                />
              </>
            )}
            {page === "Inventory" && (
              <>
                {picker}
                {table(
                  admin
                    ? parts
                    : parts.map(
                        ({
                          part,
                          item,
                          brand,
                          rack,
                          stock,
                          unit,
                          availability,
                        }) => ({
                          part,
                          item,
                          brand,
                          rack,
                          stock,
                          unit,
                          availability,
                        }),
                      ),
                  (r) => (
                    <div className="bar">
                      {admin && (
                        <Button
                          onClick={() =>
                            openEdit({
                              ...r,
                              minimum:
                                data.products.find((p) => p.id === r.id)
                                  .minimum ?? "",
                            })
                          }
                        >
                          Edit
                        </Button>
                      )}
                      <Button
                        onClick={() => {
                          go("Issue");
                          Pick(r.part);
                        }}
                      >
                        Issue
                      </Button>
                    </div>
                  ),
                )}
              </>
            )}
            {forms[page] && (
              <section key={edit.id || "new"}>
                <h3>
                  {page === "Users"
                    ? "Create store account"
                    : edit.id
                      ? "Update record"
                      : "Enter details"}
                </h3>
                {forms[page].includes("part") &&
                  !["Product", "Edit"].includes(page) &&
                  picker}
                <form onSubmit={submit}>
                  <div className="form">
                    {forms[page].split(" ").map(field)}
                  </div>
                  <Button>
                    {page === "Users"
                      ? "Create account"
                      : page === "Propose"
                        ? "Send for approval"
                        : "Save"}
                  </Button>
                </form>
              </section>
            )}
            {page === "Issue" &&
              (voucher ? (
                <section>
                  <h3>Issue voucher · {voucher}</h3>
                  {table(
                    events
                      .filter((r) => r.batch === voucher)
                      .map((r) => {
                        const m = displayMove(r);
                        return {
                          transaction_id: m.transaction_id,
                          created: m.created,
                          day: m.day,
                          part: m.part,
                          item: m.item,
                          brand: m.brand,
                          rack: m.rack,
                          qty: m.qty,
                          site: m.site,
                          job: m.job,
                          remarks: m.remarks,
                          issue_remarks: m.issue_remarks,
                          store_person: m.store_person,
                          username: m.username,
                          prior: m.prior,
                          closing: m.closing,
                        };
                      }),
                    undefined,
                    "Issued parts",
                  )}
                  <Button onClick={() => W("")}>Next issue</Button>
                </section>
              ) : (
                <>
                  {!review && (
                    <section>
                      {picker}
                      <form onSubmit={add}>
                        <div className="form">
                          {["part", "qty:number", "remarks?"].map(field)}
                        </div>
                        <Button>Add part</Button>
                      </form>
                    </section>
                  )}
                  {cart.length > 0 && (
                    <>
                      {table(
                        cart,
                        review
                          ? undefined
                          : (r) => (
                              <Button
                                onClick={() =>
                                  Cart(cart.filter((c) => c !== r))
                                }
                              >
                                Remove
                              </Button>
                            ),
                        "Issue list",
                      )}
                      <section>
                        <form
                          hidden={!!review}
                          onSubmit={(e) => {
                            e.preventDefault();
                            V(values(e));
                          }}
                        >
                          <div className="form">
                            {["site?", "job?", "remarks?"].map(field)}
                          </div>
                          <Button>Review issue</Button>
                        </form>
                        {review && (
                          <>
                            <h3>
                              {provided(review.site)} · {provided(review.job)}
                              {review.remarks ? " · " + review.remarks : ""}
                            </h3>
                            <div className="bar">
                              <Button onClick={() => V(null)}>Back</Button>
                              <Button
                                onClick={() => post("Issue", cart, review)}
                              >
                                Confirm issue
                              </Button>
                            </div>
                          </>
                        )}
                      </section>
                    </>
                  )}
                </>
              ))}
            {page === "History" &&
              table(
                (admin ? issues : moves).map(displayMove),
                admin ? viewAction : undefined,
              )}
            {page === "Alerts" &&
              table(parts.filter((p) => alerts.includes(p)))}
            {["Site", "Rack", "Brand"].includes(page) &&
              table(
                directory.filter((d) => d.kind === page),
                (r) => <Button onClick={() => openEdit(r)}>Edit</Button>,
              )}
            {page === "Request" &&
              table(orders, (r) =>
                r.pending && !r.cancelled ? (
                  <Button
                    onClick={() =>
                      confirm("Cancel request?") &&
                      post("Cancel", [{ id: r.id }])
                    }
                  >
                    Cancel
                  </Button>
                ) : null,
              )}
            {page === "Period" && table(data.periods)}
            {page === "D365" && table(data.reconciliation.map(join))}
            {["Approvals", "Propose"].includes(page) &&
              table(
                data.proposals.map(join),
                admin
                  ? (r) =>
                      r.status === "Pending" && (
                        <div className="bar">
                          {["Approve", "Reject"].map((op) => (
                            <Button
                              key={op}
                              onClick={() =>
                                confirm(op + " this request?") &&
                                post(op, [{ id: r.id }])
                              }
                            >
                              {op}
                            </Button>
                          ))}
                        </div>
                      )
                  : undefined,
              )}
            {page === "Import" && (
              <>
                <Import products={inventory} post={post} />
                {table(
                  data.batches.filter((h) => h.filename),
                  undefined,
                  "Import history",
                )}
              </>
            )}
            {page === "Reports" && (
              <>
                <select value={report} onChange={(e) => T(e.target.value)}>
                  {Object.keys(reports).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <p>
                  Period balances include all sites and operators. D365 and
                  pending requests show current values.
                </p>
                {table(
                  reports[report],
                  admin && ["Issues", "Ledger"].includes(report)
                    ? viewAction
                    : undefined,
                  report,
                )}
              </>
            )}
            {page === "Labels" && (
              <>
                <div className="bar controls">
                  <label>
                    Width in mm
                    <input
                      type="number"
                      min={35}
                      max={190}
                      value={size}
                      onChange={(e) => Z(+e.target.value)}
                    />
                  </label>
                  <Button onClick={() => print()}>Print / Save PDF</Button>
                </div>
                <div className="bar">
                  {parts.map((p) => (
                    <article
                      key={p.id}
                      style={{ width: size + "mm", breakInside: "avoid" }}
                    >
                      <QRCodeSVG value={p.qr} size={85} />
                      <h3>{p.part}</h3>
                      {p.item}
                      <br />
                      {p.brand} · {p.rack}
                    </article>
                  ))}
                </div>
              </>
            )}
            {page === "Audit" && table([...logs].reverse())}
            {page === "Users" && (
              <UserList
                profiles={profiles}
                users={users}
                refresh={refresh}
                message={M}
              />
            )}
            {page === "Backup" && (
              <section>
                <h3>Application export</h3>
                <p>
                  Use scripts/recovery.mjs for consistent database snapshots and
                  staged restores. This JSON copy is for inspection only.
                </p>
                <Button
                  onClick={async () => {
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(
                      new Blob([
                        JSON.stringify({ ...data, audit: await read("audit") }),
                      ]),
                    );
                    a.download = "jubail-" + today() + ".json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
                  }}
                >
                  Download JSON
                </Button>
              </section>
            )}
          </fieldset>
        </div>
        {viewHead && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Stock out transaction details"
            onClick={() => View(null)}
          >
            <section className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="bar">
                <h3>Stock out details</h3>
                <Button
                  type="button"
                  className="soft"
                  onClick={() => print()}
                >
                  Print
                </Button>
                <Button
                  type="button"
                  className="soft"
                  aria-label="Close details"
                  onClick={() => View(null)}
                >
                  <X size={16} /> Close
                </Button>
              </div>
              <div className="details-grid">
                <p>
                  <small>Transaction ID</small>
                  {viewHead.batch}
                </p>
                <p>
                  <small>Date and time</small>
                  {viewHead.created
                    ? new Date(viewHead.created).toLocaleString()
                    : provided(viewHead.day)}
                </p>
                <p>
                  <small>Store person</small>
                  {provided(viewHead.store_person)}
                </p>
                <p>
                  <small>Username</small>
                  {provided(viewHead.username)}
                </p>
                <p>
                  <small>Site name</small>
                  {provided(viewHead.site)}
                </p>
                <p>
                  <small>Job ref / SRN#</small>
                  {provided(viewHead.job)}
                </p>
                <p>
                  <small>Remarks</small>
                  {provided(viewHead.issue_remarks)}
                </p>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Part number</th>
                      <th>Item name</th>
                      <th>Brand</th>
                      <th>Rack location</th>
                      <th>Quantity issued</th>
                      <th>Remarks</th>
                      <th>Stock before issue</th>
                      <th>Stock after issue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewItems.map((m) => (
                      <tr key={m.id}>
                        <td>{provided(m.part)}</td>
                        <td>{provided(m.item)}</td>
                        <td>{provided(m.brand)}</td>
                        <td>{provided(m.rack)}</td>
                        <td>{m.qty}</td>
                        <td>{provided(m.remarks)}</td>
                        <td>{provided(m.prior)}</td>
                        <td>{provided(m.closing)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
root.render(
  db ? (
    <Boundary>
      <App />
    </Boundary>
  ) : (
    <section>
      <h1>Jubail Workshop</h1>Configure Supabase using README.md and restart the
      app.
    </section>
  ),
);
