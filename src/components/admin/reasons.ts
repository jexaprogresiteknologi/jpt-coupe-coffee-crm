/** The stamp correction reasons in words, for the form and the audit log. */
import type { AdjustReason } from "@/crm/admin/members";

export const REASON_LABELS: Record<AdjustReason, string> = {
  missed_scan: "Missed scan",
  wrong_member: "Wrong member",
  complaint: "Complaint",
  test: "Test",
  other: "Other",
};
