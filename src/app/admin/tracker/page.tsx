import { auth } from "@/auth";
import { listApplications } from "@/lib/applications-store";
import { getConfig } from "@/lib/config-store";
import { getSyncState } from "@/lib/gmail-sync-state";
import { getGoogleConnection } from "@/lib/oauth-tokens-store";
import { GmailConnectCard } from "./gmail-connect-card";
import { TrackerClient } from "./tracker-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ gmail?: string; reason?: string }>;

export default async function TrackerPage({
  searchParams,
}: Readonly<{
  searchParams: SearchParams;
}>) {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const [applications, connection, gmailEmail, syncState, params] = await Promise.all([
    listApplications(session.user.id),
    getGoogleConnection(session.user.id),
    getConfig(`gmail_email:${session.user.id}`),
    getSyncState(session.user.id),
    searchParams,
  ]);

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

      <GmailConnectCard
        connected={connection.connected}
        gmailEmail={gmailEmail}
        lastSyncedAt={syncState?.last_synced_at ?? null}
        lastSyncError={syncState?.last_error ?? null}
        callbackStatus={params.gmail ?? null}
        callbackReason={params.reason ?? null}
      />

      <TrackerClient initialApplications={applications} />
    </main>
  );
}
