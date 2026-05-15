"use client";

import { useState } from "react";

export function ChangePasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);

    if (next !== confirm) {
      setMessage({ kind: "err", text: "New password and confirmation do not match." });
      return;
    }
    if (next.length < 8) {
      setMessage({ kind: "err", text: "New password must be at least 8 characters." });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, new: next }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; message?: string };

      if (!res.ok) {
        setMessage({ kind: "err", text: json.error ?? `HTTP ${res.status}` });
        setBusy(false);
        return;
      }

      setMessage({
        kind: "ok",
        text: json.message ?? "Password updated. Redirecting to login…",
      });
      setCurrent("");
      setNext("");
      setConfirm("");
      setTimeout(() => {
        window.location.href = "/login";
      }, 1500);
    } catch (error) {
      setMessage({
        kind: "err",
        text: error instanceof Error ? error.message : "Request failed.",
      });
      setBusy(false);
    }
  }

  return (
    <section className="rounded-md border border-[#dfe4ec] bg-white">
      <header className="border-b border-[#dfe4ec] px-4 py-3">
        <h2 className="text-sm font-semibold text-[#111827]">Change password</h2>
        <p className="text-xs text-[#64748b]">
          You will be signed out after a successful change.
        </p>
      </header>
      <form onSubmit={handleSubmit} className="grid gap-3 p-4">
        <label className="grid gap-1 text-sm">
          <span>Current password</span>
          <input
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            required
            className="rounded border border-[#d8dee8] px-2.5 py-1.5 font-mono text-sm"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span>New password</span>
          <input
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            className="rounded border border-[#d8dee8] px-2.5 py-1.5 font-mono text-sm"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span>Confirm new password</span>
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            className="rounded border border-[#d8dee8] px-2.5 py-1.5 font-mono text-sm"
          />
        </label>
        {message ? (
          <p
            className={
              message.kind === "ok"
                ? "rounded border border-[#86efac] bg-[#f0fdf4] px-3 py-2 text-xs text-[#166534]"
                : "rounded border border-[#fca5a5] bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]"
            }
          >
            {message.text}
          </p>
        ) : null}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937] disabled:opacity-50"
          >
            {busy ? "Updating…" : "Update password"}
          </button>
        </div>
      </form>
    </section>
  );
}
