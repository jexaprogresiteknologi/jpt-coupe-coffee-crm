/** POST { name?, email?, phone?, birthMonth?, birthDay? }: staff correct details; email and phone need an owner. */
import { z } from "zod";
import { editMember } from "@/crm/members/edit";
import { normalizePhone } from "@/crm/members/phone";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    email: z.string().trim().max(254).pipe(z.email()).optional(),
    phone: z.string().trim().max(30).optional(),
    birthMonth: z.number().int().min(1).max(12).nullable().optional(),
    birthDay: z.number().int().min(1).max(31).nullable().optional(),
  })
  .refine((v) => (v.birthMonth == null) === (v.birthDay == null))
  // 2000 was a leap year, so 29 February is allowed.
  .refine((v) => !v.birthMonth || !v.birthDay || v.birthDay <= new Date(Date.UTC(2000, v.birthMonth, 0)).getUTCDate());

const ERRORS = {
  not_found: ["No such member.", 404],
  forbidden: ["Only an owner can change the email or phone number.", 403],
  email_taken: ["Another member uses that email.", 409],
  phone_taken: ["Another member uses that phone number.", 409],
} as const;

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "staff", async (admin, raw) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    const body = Body.safeParse(raw);
    if (!id.success || !body.success) return json({ error: "Check the details. A birthday needs both day and month." }, 400);
    const { name, email, phone, birthMonth, birthDay } = body.data;
    const phoneE164 = phone === undefined ? undefined : normalizePhone(phone);
    if (phoneE164 === null) return json({ error: "That isn't an Indonesian mobile number." }, 400);
    const birthday = birthMonth === undefined ? undefined : birthMonth && birthDay ? { month: birthMonth, day: birthDay } : null;
    const result = await editMember(db(), admin, id.data, { name, email, phoneE164, birthday });
    if (result === "done") return json({ ok: true });
    const [error, status] = ERRORS[result];
    return json({ error }, status);
  });
}
