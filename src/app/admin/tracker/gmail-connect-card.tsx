"use client";

import { useState } from "react";

type Props = Readonly<{
  connected: boolean;
  gmailEmail: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  callbackStatus: string | null;
  callbackReason: string | null;
}>;

function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diff = Date.now() - then;
  if (diff < 0) return "just now";
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d ago`;
  return new Date(iso).toLocaleDateString();
}

function formatAbsolute(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

type SyncResultSummary = {
  ok: boolean;
  scanned?: number;
  recruiterFiltered?: number;
  classified?: number;
  created?: number;
  updated?: number;
  skipped?: number;
  elapsedMs?: number;
  errors?: string[];
  error?: string;
};

function ConnectedInfo({
  gmailEmail,
  lastSyncedAt,
  lastSyncError,
}: Readonly<{
  gmailEmail: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}>) {
  return (
    <>
      <p className="text-xs text-[#64748b]">
        Connected{gmailEmail ? ` as ${gmailEmail}` : ""}. Run sync now or wait for the
        daily cron.
      </p>
      {lastSyncedAt ? (
        <p
          className="mt-1 text-xs text-[#64748b]"
          title={formatAbsolute(lastSyncedAt)}
        >
          Last sync: {formatRelative(lastSyncedAt)} · {formatAbsolute(lastSyncedAt)}
        </p>
      ) : (
        <p className="mt-1 text-xs text-[#64748b]">Last sync: never</p>
      )}
      {lastSyncError ? (
        <p className="mt-1 text-xs text-[#b91c1c]">Last error: {lastSyncError}</p>
      ) : null}
    </>
  );
}

function ActionButtons({
  busy,
  onSync,
  onDisconnect,
}: Readonly<{
  busy: "disconnect" | "sync" | null;
  onSync: () => void;
  onDisconnect: () => void;
}>) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy !== null}
        onClick={onSync}
        className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937] disabled:opacity-50"
      >
        {busy === "sync" ? "Syncing…" : "Sync now"}
      </button>
      <button
        type="button"
        disabled={busy !== null}
        onClick={onDisconnect}
        className="rounded-md border border-[#fca5a5] bg-white px-3 py-1.5 text-sm font-medium text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
      >
        {busy === "disconnect" ? "Disconnecting…" : "Disconnect"}
      </button>
    </div>
  );
}

export function GmailConnectCard({
  connected,
  gmailEmail,
  lastSyncedAt,
  lastSyncError,
  callbackStatus,
  callbackReason,
}: Props) {
  const [busy, setBusy] = useState<"disconnect" | "sync" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<SyncResultSummary | null>(null);

  async function handleDisconnect() {
    if (!confirm("Disconnect Gmail? Tokens will be revoked.")) return;
    setBusy("disconnect");
    setError(null);
    try {
      const res = await fetch("/api/auth/google/disconnect", { method: "POST" });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? `HTTP ${res.status}`);
        setBusy(null);
        return;
      }
      window.location.replace("/admin/tracker");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
      setBusy(null);
    }
  }

  async function handleSync() {
    setBusy("sync");
    setError(null);
    setLastSync(null);
    try {
      const res = await fetch("/api/sync/gmail", { method: "POST" });
      const raw = await res.text();
      let json: SyncResultSummary | null = null;
      try {
        json = JSON.parse(raw) as SyncResultSummary;
      } catch {
        const fallback =
          res.status === 504
            ? "Sync timed out. Daily cron will pick up remaining mail; try Sync now again in a minute."
            : `HTTP ${res.status}. ${raw.slice(0, 120)}`;
        setError(fallback);
        setBusy(null);
        return;
      }
      if (!res.ok || json.ok === false) {
        setError(json.error ?? `HTTP ${res.status}`);
        setLastSync(json);
        setBusy(null);
        return;
      }
      setLastSync(json);
      // Reload Kanban with any new rows.
      window.location.replace("/admin/tracker");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed.");
      setBusy(null);
    }
  }

  return (
    <section className="rounded-md border border-[#dfe4ec] bg-white p-4">
      {callbackStatus === "ok" ? (
        <p className="mb-3 rounded border border-[#86efac] bg-[#f0fdf4] px-3 py-2 text-xs text-[#166534]">
          Gmail connected.
        </p>
      ) : null}
      {callbackStatus === "error" ? (
        <p className="mb-3 rounded border border-[#fca5a5] bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]">
          Connect failed{callbackReason ? `: ${callbackReason}` : ""}.
        </p>
      ) : null}
      {error ? (
        <p className="mb-3 rounded border border-[#fca5a5] bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#111827]">Gmail sync</h2>
          {connected ? (
            <ConnectedInfo
              gmailEmail={gmailEmail}
              lastSyncedAt={lastSyncedAt}
              lastSyncError={lastSyncError}
            />
          ) : (
            <p className="text-xs text-[#64748b]">
              Not connected. Link your Gmail account to auto-discover applications from
              recruiter emails.
            </p>
          )}
        </div>
        {connected ? (
          <ActionButtons busy={busy} onSync={handleSync} onDisconnect={handleDisconnect} />
        ) : (
          // OAuth requires a full document navigation, not a prefetched/client-side route.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a
            href="/api/auth/google/connect"
            className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937]"
          >
            Connect Gmail
          </a>
        )}
      </div>

      {lastSync ? (
        <p className="mt-3 rounded border border-[#bfdbfe] bg-[#eff6ff] px-3 py-2 text-xs text-[#1e3a8a]">
          Scanned {lastSync.scanned ?? 0} · Recruiter {lastSync.recruiterFiltered ?? 0} ·
          Created {lastSync.created ?? 0} · Updated {lastSync.updated ?? 0} · Skipped{" "}
          {lastSync.skipped ?? 0}
          {lastSync.elapsedMs ? ` · ${(lastSync.elapsedMs / 1000).toFixed(1)}s` : ""}
        </p>
      ) : null}
    </section>
  );
}
