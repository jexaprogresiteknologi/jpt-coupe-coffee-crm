/** Building blocks shared by the admin pages. No state, so server and client pages can both use them. */
import Link from "next/link";
import type { ReactNode } from "react";
import { TIER_STYLE } from "@/components/member/tier-style";
import { TIER_NAMES, type TierId } from "@/crm/tiers";

export const field =
  "min-h-10 w-full rounded-lg border border-rule bg-white/70 px-3 py-2 text-sm text-ink outline-none focus:border-walnut focus:ring-2 focus:ring-walnut/15 disabled:opacity-60";
export const primaryButton =
  "inline-flex min-h-10 items-center justify-center rounded-lg bg-walnut px-4 text-sm font-semibold text-cream transition-colors hover:bg-walnut-dark hover:text-cream disabled:opacity-60";
export const quietButton =
  "inline-flex min-h-10 items-center justify-center rounded-lg border border-rule bg-card px-4 text-sm font-medium text-body transition-colors hover:border-walnut/40";

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-serif text-4xl leading-tight text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-body">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  note,
  action,
  children,
  flush = false,
  className = "",
}: {
  title?: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
  /** Tables run to the panel's edges. */
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-rule bg-card ${className}`}>
      {title && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pb-3 pt-4">
          <div>
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {note && <p className="text-xs text-muted">{note}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "" : "px-5 pb-5"}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-xl border border-rule bg-card px-5 py-4">
      <dt className="text-sm text-body">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tracking-tight text-ink">{value}</dd>
      {hint && <dd className="mt-1 text-xs text-muted">{hint}</dd>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 pb-6 pt-2 text-sm text-muted">{children}</p>;
}

export function LevelDot({ tier }: { tier: TierId }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: TIER_STYLE[tier].card }} />;
}

export function LevelBadge({ tier }: { tier: TierId }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-rule bg-paper px-2.5 py-0.5 text-xs font-medium text-ink">
      <LevelDot tier={tier} />
      {TIER_NAMES[tier]}
    </span>
  );
}

export function Tag({ tone = "plain", children }: { tone?: "plain" | "bad"; children: ReactNode }) {
  const tones = { plain: "bg-tile text-body", bad: "bg-[#f4dcd6] text-[#8a2b1c]" };
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function Meter({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 w-full overflow-hidden rounded-full bg-tile"
    >
      <div className="h-full rounded-full bg-walnut" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const words = name.trim().split(/\s+/);
  const initials = `${words[0]?.[0] ?? ""}${words.length > 1 ? words[words.length - 1][0] : ""}`.toUpperCase();
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-tile font-semibold text-walnut ${size === "lg" ? "size-14 text-lg" : "size-8 text-xs"}`}
    >
      {initials}
    </span>
  );
}

export function MemberLink({ id, name, detail }: { id: string; name: string; detail?: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} />
      <span className="min-w-0">
        <Link href={`/admin/members/${id}`} className="block truncate font-medium text-ink hover:underline">
          {name}
        </Link>
        {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
      </span>
    </span>
  );
}

/** Table cells. The first and last line up with the panel's title. */
export const th = "whitespace-nowrap border-y border-rule bg-paper/60 px-3 py-2 text-left text-xs font-medium text-muted first:pl-5 last:pr-5";
export const td = "px-3 py-2.5 align-middle first:pl-5 last:pr-5";
export const tr = "border-b border-rule last:border-b-0 hover:bg-paper/70";

export function Table({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-body">
        <thead>
          <tr>{head}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
