/** POST: an owner reads the product categories from Runchise. Changes nothing there. */
import { listCategories } from "@/crm/runchise";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

export async function POST(request: Request) {
  return adminRoute(request, "owner", async (admin) => json(await listCategories(db(), admin.orgId)));
}
