"use client";

import { useState, useTransition } from "react";
import {
  deleteConfigAction,
  revealConfigAction,
  upsertConfigAction,
} from "./actions";

export type ConfigKeyRow = {
  key: string;
  description: string | null;
  updated_at: string;
  isSecret: boolean;
};

type Suggested = {
  key: string;
  description: string;
  isSecret?: boolean;
};

const SUGGESTED_KEYS: Suggested[] = [
  { key: "grok_api_key", description: "xAI Grok or Groq LLM API key" },
  { key: "google_oauth_client_id", description: "Google OAuth client ID", isSecret: false },
  { key: "google_oauth_client_secret", description: "Google OAuth client secret" },
  { key: "huggingface_api_key", description: "HF Inference API token (embeddings on Vercel)" },
  { key: "gmail_sync_query", description: "Gmail search query for sync", isSecret: false },
];

export function SettingsClient({ initialKeys }: { initialKeys: ConfigKeyRow[] }) {
  const [, startTransition] = useTransition();
  const [editing, setEditing] = useState<{ key: string; value: string; description: string; isSecret: boolean } | null>(
    null,
  );
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function openCreate(initial?: Suggested) {
    setError(null);
    setEditing({
      key: initial?.key ?? "",
      value: "",
      description: initial?.description ?? "",
      isSecret: initial?.isSecret ?? true,
    });
  }

  function openEdit(row: ConfigKeyRow) {
    setError(null);
    setEditing({
      key: row.key,
      value: "",
      description: row.description ?? "",
      isSecret: row.isSecret,
    });
  }

  async function handleSubmit(formData: FormData) {
    setError(null);
    const result = await upsertConfigAction(null, formData);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEditing(null);
    setRevealed((prev) => {
      const next = { ...prev };
      delete next[result.key!];
      return next;
    });
  }

  async function handleReveal(key: string) {
    setBusyKey(key);
    setError(null);
    const result = await revealConfigAction(key);
    setBusyKey(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setRevealed((prev) => ({ ...prev, [key]: result.value ?? "" }));
  }

  function hide(key: string) {
    setRevealed((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function handleDelete(key: string) {
    if (!confirm(`Delete config key "${key}"? This cannot be undone.`)) return;
    setBusyKey(key);
    setError(null);
    const result = await deleteConfigAction(key);
    setBusyKey(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    hide(key);
    startTransition(() => {
      // revalidatePath already fired server-side; trigger refresh
      window.location.reload();
    });
  }

  const existingKeys = new Set(initialKeys.map((k) => k.key));
  const missingSuggested = SUGGESTED_KEYS.filter((s) => !existingKeys.has(s.key));

  return (
    <div className="grid gap-5">
      {error ? (
        <div className="rounded-md border border-[#fca5a5] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">
          {error}
        </div>
      ) : null}

      <section className="rounded-md border border-[#dfe4ec] bg-white">
        <header className="flex items-center justify-between border-b border-[#dfe4ec] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">Stored keys</h2>
            <p className="text-xs text-[#64748b]">
              Encrypted at rest. Values revealed on demand.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCreate()}
            className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937]"
          >
            Add key
          </button>
        </header>

        {initialKeys.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[#64748b]">No keys yet. Add one below.</p>
        ) : (
          <ul className="divide-y divide-[#eef0f4]">
            {initialKeys.map((row) => {
              const plain = revealed[row.key];
              return (
                <li key={row.key} className="grid gap-1 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-sm text-[#111827]">{row.key}</code>
                      {row.isSecret ? (
                        <span className="rounded bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#92400e]">
                          secret
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      {plain === undefined ? (
                        <button
                          type="button"
                          disabled={busyKey === row.key}
                          onClick={() => handleReveal(row.key)}
                          className="rounded-md border border-[#d8dee8] px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#f1f5f9] disabled:opacity-50"
                        >
                          {busyKey === row.key ? "Loading…" : "Reveal"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => hide(row.key)}
                          className="rounded-md border border-[#d8dee8] px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#f1f5f9]"
                        >
                          Hide
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="rounded-md border border-[#d8dee8] px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#f1f5f9]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === row.key}
                        onClick={() => handleDelete(row.key)}
                        className="rounded-md border border-[#fca5a5] px-2.5 py-1 text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {row.description ? (
                    <p className="text-xs text-[#64748b]">{row.description}</p>
                  ) : null}
                  {plain !== undefined ? (
                    <pre className="mt-1 max-w-full overflow-x-auto rounded bg-[#0f172a] px-3 py-2 text-xs text-[#e2e8f0]">
                      {plain}
                    </pre>
                  ) : null}
                  <p className="text-[10px] text-[#94a3b8]">
                    updated {new Date(row.updated_at).toLocaleString()}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {missingSuggested.length > 0 ? (
        <section className="rounded-md border border-[#dfe4ec] bg-white">
          <header className="border-b border-[#dfe4ec] px-4 py-3">
            <h2 className="text-sm font-semibold text-[#111827]">Suggested keys</h2>
            <p className="text-xs text-[#64748b]">
              Click to pre-fill the form with a known key name.
            </p>
          </header>
          <ul className="divide-y divide-[#eef0f4]">
            {missingSuggested.map((s) => (
              <li key={s.key} className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <code className="font-mono text-sm">{s.key}</code>
                  <p className="text-xs text-[#64748b]">{s.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openCreate(s)}
                  className="rounded-md border border-[#d8dee8] px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#f1f5f9]"
                >
                  Add
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {editing ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
        >
          <form
            action={handleSubmit}
            className="grid w-full max-w-md gap-3 rounded-md bg-white p-5 shadow-xl"
          >
            <h3 className="text-base font-semibold">
              {existingKeys.has(editing.key) ? "Update key" : "Add key"}
            </h3>
            <label className="grid gap-1 text-sm">
              <span>Key</span>
              <input
                name="key"
                defaultValue={editing.key}
                readOnly={existingKeys.has(editing.key)}
                required
                className="rounded border border-[#d8dee8] px-2.5 py-1.5 font-mono text-sm"
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span>Value</span>
              <input
                name="value"
                type="password"
                defaultValue=""
                required
                autoComplete="off"
                placeholder="Paste secret value"
                className="rounded border border-[#d8dee8] px-2.5 py-1.5 font-mono text-sm"
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span>Description</span>
              <input
                name="description"
                defaultValue={editing.description}
                className="rounded border border-[#d8dee8] px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="isSecret"
                value="true"
                defaultChecked={editing.isSecret}
              />
              <span>Mark as secret</span>
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-md border border-[#d8dee8] px-3 py-1.5 text-sm font-medium text-[#475569] hover:bg-[#f1f5f9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#111] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1f2937]"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
