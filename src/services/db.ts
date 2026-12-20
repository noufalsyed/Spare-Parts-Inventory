import { createClient } from "@supabase/supabase-js";
const env = import.meta.env;
export const db =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)
    : null;
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Riyadh" });
export async function read(name: string) {
  let all: any[] = [];
  for (;;) {
    const { data, error } = await db
      .from(name)
      .select("*")
      .order(
        ["balances", "originals"].includes(name)
          ? "product"
          : name === "periods"
            ? "month"
            : "id",
      )
      .range(all.length, all.length + 499);
    if (error) throw error;
    all.push(...data);
    if (data.length < 500) return all;
  }
}
export const tables =
  "profiles directory products balances ledger batches originals proposals requests reconciliation periods settings".split(
    " ",
  );
export async function accounts(input?: any) {
  const res = await fetch("/.netlify/functions/accounts", {
    method: input ? "POST" : "GET",
    headers: {
      Authorization:
        "Bearer " + (await db.auth.getSession()).data.session?.access_token,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw Error(await res.text());
  if (!input) return res.json();
}
