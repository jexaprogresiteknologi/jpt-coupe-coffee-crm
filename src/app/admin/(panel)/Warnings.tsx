import Link from "next/link";
import type { SyncRun } from "@/crm/sync/runs";

/** Reading sales has not succeeded for this long: stamps are not arriving. */
const STALE_MINUTES = 15;

export function Warnings({ problems, runs, runchiseOn, now = new Date() }: {
  problems: number;
  runs: SyncRun[];
  runchiseOn: boolean;
  now?: Date;
}) {
  const sales = runs.find((r) => r.job === "sync-sales");
  const stale =
    runchiseOn && (!sales?.lastSuccessAt || now.getTime() - sales.lastSuccessAt.getTime() > STALE_MINUTES * 60_000);
  const warnings: { text: string; href: string; link: string }[] = [];
  if (stale) {
    warnings.push({ text: "Sales are not arriving from Runchise.", href: "/admin/integration", link: "Check the connection" });
  }
  const mail = runs.find((r) => r.job === "sign-in-email");
  if (mail?.lastErrorAt && (!mail.lastSuccessAt || mail.lastErrorAt > mail.lastSuccessAt)) {
    if (now.getTime() - mail.lastErrorAt.getTime() < 86_400_000) {
      warnings.push({
        text: "Sign-in emails are failing, so people can't get their codes.",
        href: "/admin/integration#email",
        link: "Details",
      });
    }
  }
  if (problems > 0) {
    warnings.push({
      text: `${problems} ${problems === 1 ? "problem needs" : "problems need"} a person.`,
      href: "/admin/problems",
      link: "See them",
    });
  }
  if (warnings.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {warnings.map((w) => (
        <li key={w.href} className="flex flex-wrap items-center gap-3 rounded-xl bg-[#f4dcd6] px-5 py-3 text-sm text-[#8a2b1c]">
          {w.text}
          <Link href={w.href} className="font-semibold underline">
            {w.link}
          </Link>
        </li>
      ))}
    </ul>
  );
}
