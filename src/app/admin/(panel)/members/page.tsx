import Link from "next/link";
import {
  Empty,
  field,
  LevelBadge,
  LevelDot,
  MemberLink,
  Meter,
  PageHeader,
  Panel,
  primaryButton,
  quietButton,
  Table,
  Tag,
  td,
  th,
  tr,
} from "@/components/admin/ui";
import { defaultDirection, listMembers, parseListQuery, PAGE_SIZE, type ListQuery, type Sort } from "@/crm/admin/member-list";
import { memberRows } from "@/crm/admin/members";
import { TIER_IDS, TIER_NAMES } from "@/crm/tiers";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date, memberNumber, rupiah } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";

export const metadata = { title: "Members" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

type Params = Record<string, string | string[] | undefined>;

/** The address of this list with some choices changed. Defaults are left out. */
function address(search: string, query: ListQuery, change: Partial<ListQuery>) {
  const next = { ...query, page: 1, ...change };
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (next.level) params.set("level", next.level);
  if (next.sort !== "number") params.set("sort", next.sort);
  if (next.dir !== defaultDirection(next.sort)) params.set("dir", next.dir);
  if (next.page > 1) params.set("page", String(next.page));
  const text = params.toString();
  return text ? `/admin/members?${text}` : "/admin/members";
}

export default async function AdminMembersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.slice(0, 80) : "";
  const query = parseListQuery(params);
  const [rows, tiers, timezone] = await Promise.all([
    memberRows(db(), admin.orgId, { search }),
    getTiers(db(), admin.orgId),
    outletTimezone(admin.orgId),
  ]);
  const list = listMembers(rows, tiers, query);
  const first = (list.page - 1) * PAGE_SIZE + 1;

  const column = (label: string, sort: Sort, right = false, show = "") => {
    const current = query.sort === sort;
    const dir = current ? (query.dir === "asc" ? "desc" : "asc") : defaultDirection(sort);
    return (
      <th className={`${th} ${right ? "text-right" : ""} ${show}`} aria-sort={current ? (query.dir === "asc" ? "ascending" : "descending") : undefined}>
        <Link href={address(search, query, { sort, dir })} className={current ? "font-semibold text-ink" : "hover:text-ink"}>
          {label}
          <span aria-hidden className="inline-block w-3 text-center">
            {current ? (query.dir === "asc" ? "↑" : "↓") : ""}
          </span>
        </Link>
      </th>
    );
  };

  const levels = [null, ...TIER_IDS].map((id) => ({
    id,
    label: id ? TIER_NAMES[id] : "All",
    count: id ? list.counts[id] : list.everyone,
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Members"
        description={search ? `${list.everyone} found for “${search}”` : `${list.everyone} members`}
        actions={
          <form action="/admin/members" role="search" className="flex w-full flex-wrap gap-2 sm:w-auto">
            {query.level && <input type="hidden" name="level" value={query.level} />}
            <input
              key={search}
              name="q"
              defaultValue={search}
              placeholder="Name, phone, email or member number"
              aria-label="Search members"
              className={`${field} flex-1 sm:w-96 sm:flex-none`}
            />
            <button className={primaryButton}>Search</button>
            {search && (
              <Link href="/admin/members" className={quietButton}>
                Clear
              </Link>
            )}
          </form>
        }
      />

      <nav aria-label="Filter by level" className="flex gap-2 overflow-x-auto">
        {levels.map(({ id, label, count }) => (
          <Link
            key={label}
            href={address(search, query, { level: id })}
            aria-current={query.level === id ? "true" : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors ${
              query.level === id ? "border-walnut bg-walnut text-cream hover:text-cream" : "border-rule bg-card text-body hover:border-walnut/40"
            }`}
          >
            {id && <LevelDot tier={id} />}
            {label}
            <span className={query.level === id ? "text-sand" : "text-muted"}>{count}</span>
          </Link>
        ))}
      </nav>

      <Panel flush>
        {list.total === 0 ? (
          <div className="pt-4">
            <Empty>{search ? "No member matches that search." : "No members at this level yet."}</Empty>
          </div>
        ) : (
          <div className="-mt-px">
            <Table
              head={
                <>
                  {column("Member", "name")}
                  <th className={`${th} hidden 2xl:table-cell`}>Phone</th>
                  <th className={`${th} hidden sm:table-cell`}>Level</th>
                  <th className={`${th} hidden lg:table-cell`}>To the next level</th>
                  {column("Spent, 12 months", "spend", true)}
                  {column("Purchases", "visits", true, "hidden lg:table-cell")}
                  {column("Stamps", "stamps", true, "hidden md:table-cell")}
                  {column("Last purchase", "last", true, "hidden md:table-cell")}
                </>
              }
            >
              {list.members.map((m) => (
                <tr key={m.id} className={tr}>
                  <td className={`${td} md:min-w-56`}>
                    <span className="flex items-center gap-2">
                      <MemberLink id={m.id} name={m.name} detail={
                        <>
                          <span className="font-mono">{memberNumber(m.memberNo)}</span>
                          <span className="sm:hidden"> · {TIER_NAMES[m.standing.tier.id]}</span>
                        </>
                      } />
                      {m.status === "blocked" && <Tag tone="bad">Blocked</Tag>}
                    </span>
                  </td>
                  <td className={`${td} hidden whitespace-nowrap tabular-nums 2xl:table-cell`}>{m.phone}</td>
                  <td className={`${td} hidden sm:table-cell`}>
                    <LevelBadge tier={m.standing.tier.id} />
                  </td>
                  <td className={`${td} hidden min-w-40 lg:table-cell`}>
                    {m.standing.next ? (
                      <>
                        <Meter percent={m.standing.percent} label={`Progress to ${TIER_NAMES[m.standing.next.id]}`} />
                        <span className="mt-1 block whitespace-nowrap text-xs text-muted">{rupiah(m.standing.toNext)} to go</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted">Highest level</span>
                    )}
                  </td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums text-ink`}>{rupiah(m.spend)}</td>
                  <td className={`${td} hidden text-right tabular-nums lg:table-cell`}>{m.visits}</td>
                  <td className={`${td} hidden text-right tabular-nums md:table-cell`}>{m.stamps}</td>
                  <td className={`${td} hidden whitespace-nowrap text-right md:table-cell`}>
                    {m.lastPurchase ? date(m.lastPurchase, timezone) : <span className="text-muted">Never</span>}
                  </td>
                </tr>
              ))}
            </Table>
          </div>
        )}
      </Panel>

      {list.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <span>
            {first}–{first + list.members.length - 1} of {list.total}
          </span>
          {list.pages > 1 && (
            <span className="flex gap-2">
              {list.page > 1 && (
                <Link href={address(search, query, { page: list.page - 1 })} className={quietButton}>
                  Previous
                </Link>
              )}
              {list.page < list.pages && (
                <Link href={address(search, query, { page: list.page + 1 })} className={quietButton}>
                  Next
                </Link>
              )}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
