import { createClient } from "@supabase/supabase-js";
export default async (req) => {
  const db = createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
  const {
    data: { user },
  } = await db.auth.getUser(
    req.headers.get("Authorization")?.slice(7) || "invalid",
  );
  if (
    !user ||
    !(
      await db
        .from("profiles")
        .select()
        .eq("id", user.id)
        .eq("role", "admin")
        .eq("active", true)
        .maybeSingle()
    ).data
  )
    return new Response("Forbidden", { status: 403 });
  if (req.method === "GET") {
    let rows = [];
    for (let page = 1; ; page++) {
      const { data, error } = await db.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error) return new Response("Lookup failed", { status: 500 });
      rows.push(
        ...data.users.map(({ id, last_sign_in_at }) => ({
          id,
          last_sign_in_at,
        })),
      );
      if (data.users.length < 200) return Response.json(rows);
    }
  }
  if (req.method !== "POST") return new Response("", { status: 405 });
  const { username, full_name, employee, password, id, active } =
    await req.json();
  try {
    if (id) {
      const { data } = await db
        .from("profiles")
        .select()
        .eq("id", id)
        .eq("role", "store")
        .single();
      if (!data) throw Error();
      if (password) await check(db.auth.admin.updateUserById(id, { password }));
      else await check(db.from("profiles").update({ active }).eq("id", id));
      await check(
        db
          .from("audit")
          .insert({
            actor: user.id,
            entity: password ? "Password reset" : "Account status",
            after_row: { id, active },
          }),
      );
    } else {
      if (
        !/^[a-z0-9._-]{2,48}$/.test(username) ||
        !employee ||
        !full_name ||
        !password
      )
        throw Error();
      const { user: created } = await check(
        db.auth.admin.createUser({
          email: username + "@jubail.invalid",
          password,
          email_confirm: true,
        }),
      );
      try {
        await check(
          db
            .from("profiles")
            .insert({
              id: created.id,
              username,
              full_name,
              employee,
              role: "store",
            }),
        );
      } catch (e) {
        await db.auth.admin.deleteUser(created.id);
        throw e;
      }
      await check(
        db
          .from("audit")
          .insert({
            actor: user.id,
            entity: "New account",
            after_row: { username },
          }),
      );
    }
    return new Response("Saved");
  } catch {
    return new Response(
      "Account operation failed. Check username, employee ID and password policy.",
      { status: 400 },
    );
  }
};
async function check(p) {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}
