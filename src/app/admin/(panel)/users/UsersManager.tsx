"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, field, Panel, primaryButton, quietButton, Table, Tag, td, th, tr } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";

type User = { id: string; name: string; email: string; role: string; active: boolean; added: string };

const ROLES = [
  ["owner", "Owner"],
  ["staff", "Staff"],
  ["cashier", "Cashier"],
];

export function UsersManager({ users }: { users: User[] }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(path: string, body: object, done: string) {
    setBusy(true);
    setMessage(null);
    const res = await postJson(path, body);
    setBusy(false);
    setMessage(res.ok ? { ok: true, text: done } : { ok: false, text: res.error });
    if (res.ok) router.refresh();
    return res.ok;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Panel title="Add a person" note="They sign in at /admin/login with a code sent to this email.">
        <form
          className="grid gap-3 md:grid-cols-[1fr_1fr_10rem_auto] md:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            void send("/api/admin/users", data, "Added.").then((ok) => ok && form.reset());
          }}
        >
          <label className="flex flex-col gap-1 text-sm text-muted">
            Name
            <input name="name" required maxLength={80} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted">
            Email
            <input name="email" type="email" required className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted">
            Role
            <select name="role" defaultValue="cashier" className={field}>
              {ROLES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy} className={primaryButton}>
            Add
          </button>
        </form>
      </Panel>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-body" : "text-[#8a2b1c]"}`}>
          {message.text}
        </p>
      )}
      <Panel flush>
        <div className="-mt-px">
          <Table
            head={
              <>
                <th className={th}>Name</th>
                <th className={`${th} hidden md:table-cell`}>Email</th>
                <th className={th}>Role</th>
                <th className={th}>Status</th>
                <th className={`${th} hidden text-right lg:table-cell`}>Added</th>
                <th className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </>
            }
          >
            {users.map((u) => (
              <tr key={u.id} className={tr}>
                <td className={td}>
                  <span className="flex items-center gap-3 font-medium text-ink">
                    <Avatar name={u.name} />
                    {u.name}
                  </span>
                </td>
                <td className={`${td} hidden md:table-cell`}>{u.email}</td>
                <td className={td}>
                  <select
                    aria-label={`Role of ${u.name}`}
                    value={u.role}
                    disabled={busy}
                    onChange={(e) => void send(`/api/admin/users/${u.id}`, { role: e.target.value }, "Role changed.")}
                    className={`${field} min-w-28`}
                  >
                    {ROLES.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={td}>
                  <Tag tone={u.active ? "plain" : "bad"}>{u.active ? "Active" : "Off"}</Tag>
                </td>
                <td className={`${td} hidden whitespace-nowrap text-right lg:table-cell`}>{u.added}</td>
                <td className={`${td} text-right`}>
                  <button
                    type="button"
                    disabled={busy}
                    className={quietButton}
                    onClick={() => void send(`/api/admin/users/${u.id}`, { active: !u.active }, u.active ? "Switched off." : "Switched on.")}
                  >
                    {u.active ? "Switch off" : "Switch on"}
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        </div>
      </Panel>
    </div>
  );
}
