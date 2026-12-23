import { PageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { Counter } from "./Counter";

export const metadata = { title: "Counter" };
// Read per visit (session), so navigation here may wait for the server.
export const instant = false;

export default async function CounterPage() {
  await requireAdmin("cashier");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Counter" description="Take a reward code, or look a member up to give a benefit." />
      <Counter />
    </div>
  );
}
