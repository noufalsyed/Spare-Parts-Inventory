import { useRef, useState } from "react";
import Table from "./Table";
import { accounts } from "../services/db";
import "./users.css";

const dateLabel = (value: string) =>
  value
    ? new Date(value).toLocaleString("sv-SE", {
        timeZone: "Asia/Riyadh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export default function UserList({ profiles, users, refresh, message }: any) {
  const modal = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<any>(null);
  const [pending, setPending] = useState(false);
  const byName = new Map<string, any>(profiles.map((p) => [p.username, p]));
  const rows = profiles.map((p) => ({
    "Full name": p.full_name,
    Username: p.username,
    "Employee ID": p.employee,
    Role: p?.role === "admin" ? "Admin" : "Store person",
    Status: p?.active ? "Active" : "Disabled",
    Created: dateLabel(p.created).slice(0, 10),
    "Last login": dateLabel(users.find((u) => u.id === p.id)?.last_sign_in_at),
  }));
  async function change(payload, success) {
    setPending(true);
    try {
      await accounts(payload);
      modal.current?.close();
      message(success);
      await refresh();
    } catch (e) {
      if (modal.current?.open) alert(e.message);
      else message(e.message);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <Table
        title="Users"
        directory
        rows={rows}
        actions={(row) => {
          const p = byName.get(row.Username);
          if (p?.role !== "store")
            return <span className="protected-user">—</span>;
          const action = p?.active ? "Disable" : "Enable";
          return (
            <div className="account-actions">
              <button
                disabled={pending}
                className={p?.active ? "deactivate" : ""}
                onClick={() => {
                  if (confirm(action + " account " + p.username + "?"))
                    change({ id: p.id, active: !p.active }, "Account updated");
                }}
              >
                {action}
              </button>
              <button
                disabled={pending}
                className="soft"
                onClick={() => {
                  setTarget(p);
                  modal.current.showModal();
                }}
              >
                Reset password
              </button>
            </div>
          );
        }}
      />
      <dialog
        ref={modal}
        className="password-box"
        onClose={() => setTarget(null)}
      >
        {target && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const password = new FormData(e.currentTarget).get("password");
              if (password)
                change({ id: target.id, password }, "Password reset");
            }}
          >
            <h3>Reset password for {target.username}</h3>
            <label>
              Temporary password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                autoFocus
              />
            </label>
            <div className="account-actions">
              <button
                type="button"
                className="soft"
                onClick={() => modal.current.close()}
              >
                Cancel
              </button>
              <button disabled={pending}>Reset password</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
