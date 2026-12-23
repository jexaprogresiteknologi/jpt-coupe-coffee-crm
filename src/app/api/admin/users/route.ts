/** POST { email, name, role }: an owner adds an admin account. */
import { z } from "zod";
import { addAdmin } from "@/crm/admin/users";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  name: z.string().trim().min(1).max(80),
  role: z.enum(["owner", "staff", "cashier"]),
});

export async function POST(request: Request) {
  return adminRoute(request, "owner", async (admin, raw) => {
    const body = Body.safeParse(raw);
    if (!body.success) return json({ error: "Enter a name, a real email address and a role." }, 400);
    const result = await addAdmin(db(), admin, body.data);
    return result === "exists" ? json({ error: "That email already has an account." }, 409) : json({ ok: true });
  });
}
