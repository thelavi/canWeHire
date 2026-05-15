"use client";

import { useState } from "react";

type Props = Readonly<{
  connected: boolean;
  gmailEmail: string | null;
  callbackStatus: string | null;
  callbackReason: string | null;
}>;

export function GmailConnectCard({
  connected,
  gmailEmail,
  callbackStatus,
  callbackReason,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDisconnect() {
    if (!confirm("Disconnect Gmail? Tokens will be revoked.")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/google/disconnect", { method: "POST" });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? `HTTP ${res.status}`);
        setBusy(false);
        return;
      }
      window.location.replace("/admin/tracker");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
      setBusy(false);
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
              Connected{gmailEmail ? ` as ${gmailEmail}` : ""}. Daily sync (Phase 8) will
              pull recruiter emails and auto-add applications.
            </p>
          ) : (
            <p className="text-xs text-[#64748b]">
              Not connected. Link your Gmail account to auto-discover applications from
              recruiter emails.
            </p>
          )}
        </div>
        {connected ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleDisconnect}
            className="rounded-md border border-[#fca5a5] bg-white px-3 py-1.5 text-sm font-medium text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
          >
            {busy ? "Disconnecting…" : "Disconnect"}
          </button>
        ) : (
          <a
            href="/api/auth/google/connect"
            className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937]"
          >
            Connect Gmail
          </a>
        )}
      </div>
    </section>
  );
}
