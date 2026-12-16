import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { authenticateAdmin, hasRole } from "@/crm/admin/guard";
import type { AdminIdentity } from "@/crm/admin/audit";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { db } from "@/db/client";

/**
 * The signed-in admin, or a redirect to the sign-in screen. Call it from every admin page and layout:
 * layouts do not re-run on navigation, so a layout check alone does not protect the pages under it.
 * Cached per request so several components can ask without repeating the database lookup.
 */
export const requireAdmin = cache(async (required: "owner" | "staff" = "staff"): Promise<AdminIdentity> => {
  const token = (await cookies()).get(SESSION_POLICY.admin.cookie)?.value;
  const admin = await authenticateAdmin(db(), token);
  if (!admin) redirect("/admin/login");
  // Staff asking for an owner page get a 404: the page does not exist for them.
  if (!hasRole(admin, required)) notFound();
  return admin;
});
