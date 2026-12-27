import { createClient } from "@supabase/supabase-js";
const env = import.meta.env;
export const db =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
      auth: { lock: async (_name, _timeout, fn) => fn() },
    })
    : null;
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Riyadh" });
export async function read(name: string) {
  let all: any[] = [];
  for (;;) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let result;
    try {
      result = await db
        .from(name)
        .select("*")
        .order(
          ["balances", "originals"].includes(name)
            ? "product"
            : name === "periods"
              ? "month"
              : "id",
        )
        .range(all.length, all.length + 499)
        .abortSignal(controller.signal);
    } catch (e) {
      throw Error(
        name + ": " + (controller.signal.aborted ? "timed out after 15s" : e.message),
      );
    } finally {
      clearTimeout(timer);
    }
    const { data, error } = result;
    if (error) throw Error(name + ": " + error.message);
    all.push(...(data || []));
    if (!data || data.length < 500) return all;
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
