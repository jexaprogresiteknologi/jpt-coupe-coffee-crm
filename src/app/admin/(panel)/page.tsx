import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Today" };

export default async function AdminTodayPage() {
  const admin = await requireAdmin();
  return (
    <section>
      <h1 className="font-serif text-4xl text-ink">Today</h1>
      <p className="mt-3 text-body">Signed in as {admin.name}.</p>
      <p className="mt-6 text-sm text-muted">
        Members, stamps, rewards and sync status appear here as the next tasks land (A-03).
      </p>
    </section>
  );
}
