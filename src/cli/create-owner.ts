/**
 * Creates the first owner (and the organisation, if none exists yet).
 *
 *   npm run admin:create-owner -- you@example.com "Your Name" [--org-slug slug --org-name "Org name"]
 *   docker compose run --rm worker node dist/cli/create-owner.js you@example.com "Your Name" ...
 *
 * Needs DATABASE_URL. Prints ids only, never the address.
 */
import { closeDb, db } from "@/db/client";
import { createOwner } from "@/crm/admin/owner";

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const positional = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
  const [email, name] = positional;
  if (!email || !name) throw new Error('Usage: create-owner <email> "<name>" [--org-slug <slug> --org-name "<name>"]');
  const slug = flag(args, "--org-slug");
  const orgName = flag(args, "--org-name");

  const result = await createOwner(db(), { email, name, org: slug && orgName ? { slug, name: orgName } : undefined });
  console.info(`[create-owner] ${result.created ? "created" : "updated"} owner ${result.adminId}`);
}

main()
  .catch((err) => {
    console.error("[create-owner] failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(closeDb);
