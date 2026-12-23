/** POST: an owner saves the settings. */
import { Settings, saveSettings } from "@/crm/settings";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

export async function POST(request: Request) {
  return adminRoute(request, "owner", async (admin, raw) => {
    const body = Settings.safeParse(raw);
    if (!body.success) {
      const rule = body.error.issues.some((i) => i.path[0] === "earnRule");
      return json(
        { error: rule ? "For stamps, give the stamps per drink, the lowest price and at least one category id." : "Check the numbers." },
        400,
      );
    }
    await saveSettings(db(), admin, body.data);
    return json({ ok: true });
  });
}
