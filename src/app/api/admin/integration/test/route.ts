/** POST: an owner checks the connection with one read-only request. */
import { testConnection } from "@/crm/runchise";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

export async function POST(request: Request) {
  return adminRoute(request, "owner", async (admin) => json(await testConnection(db(), admin.orgId)));
}
