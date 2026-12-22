import Link from "next/link";
import { memberRows } from "@/crm/admin/members";
import { standing, TIER_NAMES } from "@/crm/tiers";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date, memberNumber, rupiah } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";

export const metadata = { title: "Members" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

const SHOWN = 100;

export default async function AdminMembersPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const admin = await requireAdmin();
  const q = (await searchParams).q;
  const search = typeof q === "string" ? q.slice(0, 80) : "";
  const [rows, tiers, timezone] = await Promise.all([
    memberRows(db(), admin.orgId, { search }),
    getTiers(db(), admin.orgId),
    outletTimezone(admin.orgId),
  ]);
  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-serif text-4xl text-ink">Members</h1>
      <form className="flex gap-2" role="search">
        <input
          name="q"
          defaultValue={search}
          placeholder="Name, phone, email or member number"
          aria-label="Search members"
          className="min-h-11 flex-1 rounded-md border border-rule bg-paper px-3 text-base"
        />
        <button className="min-h-11 rounded-full bg-walnut px-5 text-sm font-semibold text-cream">Search</button>
      </form>
      <p className="text-sm text-muted">
        {rows.length} found{rows.length > SHOWN ? `, showing the newest ${SHOWN}` : ""}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="font-mono text-xs uppercase text-muted">
            <tr className="border-b border-rule">
              {["No.", "Name", "Level", "Spent, 12 months", "Stamps", "Last purchase"].map((h) => (
                <th key={h} className="py-2 pr-4 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, SHOWN).map((m) => (
              <tr key={m.id} className="border-b border-rule text-body">
                <td className="py-3 pr-4 font-mono text-xs">{memberNumber(m.memberNo)}</td>
                <td className="py-3 pr-4">
                  <Link href={`/admin/members/${m.id}`} className="underline">
                    {m.name}
                  </Link>
                  {m.status === "blocked" && <span className="ml-2 text-xs uppercase text-[#8a2b1c]">Blocked</span>}
                </td>
                <td className="py-3 pr-4">{TIER_NAMES[standing(m.spend, tiers).tier.id]}</td>
                <td className="py-3 pr-4">{rupiah(m.spend)}</td>
                <td className="py-3 pr-4">{m.stamps}</td>
                <td className="py-3 pr-4">{m.lastPurchase ? date(m.lastPurchase, timezone) : "Never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
