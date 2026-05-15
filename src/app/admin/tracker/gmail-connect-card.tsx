"use client";

import { useState } from "react";

type Props = Readonly<{
  connected: boolean;
  gmailEmail: string | null;
  callbackStatus: string | null;
  callbackReason: string | null;
}>;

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

export function GmailConnectCard({
  connected,
  gmailEmail,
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
      const json = (await res.json()) as SyncResultSummary;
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
            <p className="text-xs text-[#64748b]">
              Connected{gmailEmail ? ` as ${gmailEmail}` : ""}. Run sync now or wait for
              the daily cron (Phase 8).
            </p>
          ) : (
            <p className="text-xs text-[#64748b]">
              Not connected. Link your Gmail account to auto-discover applications from
              recruiter emails.
            </p>
          )}
        </div>
        {connected ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleSync}
              className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937] disabled:opacity-50"
            >
              {busy === "sync" ? "Syncing…" : "Sync now"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleDisconnect}
              className="rounded-md border border-[#fca5a5] bg-white px-3 py-1.5 text-sm font-medium text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
            >
              {busy === "disconnect" ? "Disconnecting…" : "Disconnect"}
            </button>
          </div>
        ) : (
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
