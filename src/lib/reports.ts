export function group(rows, key, field = "qty") {
  const totals = new Map();
  for (const r of rows) {
    const name = r[key] || "Unassigned";
    if (r[field] != null)
      totals.set(name, (totals.get(name) || 0) + Number(r[field]));
  }
  return Array.from(totals, ([name, value]) => ({ name, value })).sort(
    (a, b) => b.value - a.value,
  );
}
export const sum = (rows, key = "qty") =>
  rows.reduce((n, r) => n + Number(r[key] ?? 0), 0);
export function reconcile(d, s) {
  const difference = d == null || s == null ? null : +(+d - s).toFixed(8);
  return {
    difference,
    status:
      difference == null
        ? "Not Reconciled"
        : difference === 0
          ? "Matched"
          : difference > 0
            ? "D365 Stock Higher"
            : "Physical Stock Higher",
  };
}
export function derive(data) {
  const {
    directory,
    products,
    balances,
    originals,
    profiles,
    batches,
    ledger,
    requests,
    settings,
  } = data;
  const by = (arr, k = "id") => Object.fromEntries(arr.map((r) => [r[k], r]));
  const names = by(directory),
    balance = by(balances, "product"),
    source = by(originals, "product"),
    people = by(profiles),
    batch = by(batches);
  const enrich = (r) => {
    const h = batch[r.batch];
    return {
      ...r,
      transaction_id: r.batch,
      username: people[h?.actor]?.username,
      store_person: people[h?.actor]?.full_name,
      created: h?.created,
      // Exact free-text site entered at issue time wins; legacy rows fall
      // back to the linked site-master name. No master record is required.
      site: h?.site_name ?? names[h?.site]?.name ?? null,
      job: h?.job ?? null,
      issue_remarks: h?.remarks ?? null,
    };
  };
  const inventory = products.map((p) => {
    const { id, part, item, unit } = p,
      { stock, d365, reference } = balance[id] || {},
      minimum = p.minimum ?? settings[0]?.minimum;
    const availability =
      stock == null
        ? "Unknown"
        : stock === 0
          ? "Out of stock"
          : minimum != null && stock <= minimum
            ? "Low stock"
            : "In stock";
    const moves = ledger.filter((l) => l.product === id),
      pending = sum(
        requests
          .filter((r) => r.product === id && !r.cancelled)
          .map((r) => ({ qty: r.qty - r.received })),
      );
    return {
      part,
      item,
      brand: names[p.brand]?.name,
      rack: names[p.rack]?.name,
      stock,
      unit,
      availability,
      minimum,
      pending,
      recommended:
        p.reorder ??
        (stock != null && minimum != null
          ? Math.max(0, (p.maximum ?? minimum) - stock - pending)
          : null),
      d365,
      reference,
      ...reconcile(d365, stock),
      received: sum(moves.filter((m) => m.kind === "Receive")),
      issued: sum(moves.filter((m) => m.kind === "Issue")),
      active: p.active,
      id,
      qr: "JW:" + id,
      ...source[id]?.source,
      details: p.details,
      created: p.created,
      updated: p.updated,
      creator: p.creator,
      maximum: p.maximum,
      reorder: p.reorder,
    };
  });
  const indexed = by(inventory);
  const join = (r) => ({
    part: indexed[r.product]?.part,
    item: indexed[r.product]?.item,
    brand: indexed[r.product]?.brand,
    rack: indexed[r.product]?.rack,
    ...enrich(r),
    remarks: r.details?.remarks ?? null,
  });
  const events = ledger
    .map((l) => ({
      ...join(l),
      month: String(l.day ?? "").slice(0, 7),
      year: String(l.day ?? "").slice(0, 4),
    }))
    .sort((a, b) => String(b.created ?? "").localeCompare(String(a.created ?? "")));
  return {
    inventory,
    events,
    join,
    orders: requests.map((r) => ({
      ...join(r),
      pending: r.qty - r.received,
      status: r.cancelled
        ? "Cancelled"
        : r.received === r.qty
          ? "Fully Received"
          : r.received
            ? "Partially Received"
            : "Requested",
    })),
  };
}
export function period(products, events, from, to) {
  return products.map((p) => {
    const all = events.filter((l) => l.product === p.id && l.day <= to),
      moves = all.filter((l) => l.day >= from);
    const closing = all[0]?.closing ?? null,
      opening = moves.length ? moves.at(-1).prior : closing;
    return {
      part: p.part,
      item: p.item,
      opening,
      received: sum(moves.filter((m) => m.kind === "Receive")),
      consumption: sum(moves.filter((m) => m.kind === "Issue")),
      closing,
      currentD365: p.d365,
      ...reconcile(p.d365, closing),
      pending: p.pending,
      remarks: p.details?.remarks,
    };
  });
}
