import { auth } from "@/auth";
import { listApplications } from "@/lib/applications-store";
import { TrackerClient } from "./tracker-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function TrackerPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const applications = await listApplications(session.user.id);

  return (
    <main className="mx-auto grid max-w-7xl gap-5 px-5 py-6 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#111827]">Application tracker</h1>
          <p className="mt-1 text-sm text-[#64748b]">
            Job applications across Gmail, referrals, and manual entries.
          </p>
        </div>
        <p className="text-xs text-[#64748b]">{applications.length} total</p>
      </header>
      <TrackerClient initialApplications={applications} />
    </main>
  );
}
