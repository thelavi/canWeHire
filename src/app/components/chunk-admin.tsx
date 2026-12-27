"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

type ChunkRow = {
  id: string;
  title: string;
  content: string;
  source: string;
  tags: string[];
  updated_at?: string;
};

type DraftChunk = {
  id: string;
  title: string;
  content: string;
  source: string;
  tagsText: string;
};

const emptyDraft: DraftChunk = {
  id: "",
  title: "",
  content: "",
  source: "manual",
  tagsText: "",
};

export function ChunkAdmin() {
  const [chunks, setChunks] = useState<ChunkRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<DraftChunk>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    void loadChunks();
  }, []);

  const filteredChunks = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return chunks;
    return chunks.filter(
      (chunk) =>
        chunk.id.toLowerCase().includes(term) ||
        chunk.title.toLowerCase().includes(term) ||
        chunk.tags.join(" ").toLowerCase().includes(term) ||
        chunk.content.toLowerCase().includes(term),
    );
  }, [chunks, filter]);

  async function loadChunks() {
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch("/api/chunks");
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Failed to load chunks.");
      setChunks(payload.chunks ?? []);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Failed to load chunks.");
    } finally {
      setIsLoading(false);
    }
  }

  function startEdit(chunk: ChunkRow) {
    setEditingId(chunk.id);
    setDraft({
      id: chunk.id,
      title: chunk.title,
      content: chunk.content,
      source: chunk.source,
      tagsText: chunk.tags.join(", "),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetDraft() {
    setEditingId(null);
    setDraft(emptyDraft);
  }

  async function saveDraft(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError("");

    const tags = draft.tagsText
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);

    const payload = {
      title: draft.title,
      content: draft.content,
      source: draft.source,
      tags,
    };

    try {
      const isUpdate = Boolean(editingId);
      const url = isUpdate ? `/api/chunks/${encodeURIComponent(editingId!)}` : "/api/chunks";
      const method = isUpdate ? "PUT" : "POST";
      const body = isUpdate ? payload : { ...payload, id: draft.id };

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Failed to save chunk.");

      await loadChunks();
      resetDraft();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Failed to save chunk.");
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteChunk(id: string) {
    if (!window.confirm(`Delete chunk "${id}"? This cannot be undone.`)) return;
    setError("");
    try {
      const response = await fetch(`/api/chunks/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Failed to delete chunk.");
      if (editingId === id) resetDraft();
      await loadChunks();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Failed to delete chunk.");
    }
  }

  async function uploadPdf(input: {
    file: File;
    kind: "resume" | "linkedin";
    idPrefix: string;
    extraTags: string;
    replace: boolean;
  }) {
    const form = new FormData();
    form.set("file", input.file);
    form.set("kind", input.kind);
    form.set("idPrefix", input.idPrefix);
    form.set("tags", input.extraTags);
    form.set("replace", String(input.replace));
    form.set("source", input.file.name);

    const response = await fetch("/api/chunks/upload", {
      method: "POST",
      body: form,
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Upload failed.");
    return result as UploadResult;
  }

  async function reindexResume() {
    if (
      !window.confirm(
        "Regenerate embeddings for the current resume chunks? Existing content will be preserved. If the index is empty, the demo resume will be seeded.",
      )
    ) {
      return;
    }
    setError("");
    try {
      const response = await fetch("/api/index-resume", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Re-index failed.");
      await loadChunks();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Re-index failed.");
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f8fb] text-[#18202f]">
      <div className="border-b border-[#dfe4ec] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#64748b]">
              Resume admin
            </p>
            <h1 className="text-2xl font-semibold text-[#111827]">Chunk editor</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="rounded-md border border-[#d8dee8] bg-white px-3 py-2 text-sm font-medium text-[#475569] transition hover:bg-[#f1f5f9]"
            >
              Back to match
            </Link>
            <button
              type="button"
              onClick={reindexResume}
              className="rounded-md border border-[#d8dee8] bg-white px-3 py-2 text-sm font-medium text-[#475569] transition hover:bg-[#f1f5f9]"
            >
              Reindex resume
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-5 px-5 py-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.95fr)]">
        <section className="grid content-start gap-4">
          <PdfUploadPanel onUpload={uploadPdf} onUploaded={loadChunks} />

          <div className="flex items-center justify-between gap-3 rounded-lg border border-[#dfe4ec] bg-white p-4 shadow-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
                Indexed chunks
              </p>
              <p className="text-sm font-semibold text-[#111827]">
                {chunks.length} in Supabase pgvector
              </p>
            </div>
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter by id, title, tag, content"
              className="min-w-[220px] flex-1 rounded-md border border-[#cfd7e3] bg-[#fbfcfe] px-3 py-2 text-sm outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6]"
            />
          </div>

          {isLoading ? (
            <div className="rounded-lg border border-dashed border-[#cfd7e3] p-6 text-sm text-[#64748b]">
              Loading chunks…
            </div>
          ) : filteredChunks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#cfd7e3] p-6 text-sm text-[#64748b]">
              No chunks. Use the form to add the first one, or reindex the demo resume.
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredChunks.map((chunk) => (
                <article
                  key={chunk.id}
                  className={`rounded-lg border bg-white p-4 shadow-sm transition ${
                    editingId === chunk.id
                      ? "border-[#176b5d] ring-2 ring-[#b8ddd6]"
                      : "border-[#dfe4ec]"
                  }`}
                >
                  <header className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-[#111827]">{chunk.title}</h2>
                      <p className="mt-0.5 text-xs text-[#64748b]">{chunk.id}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(chunk)}
                        className="rounded-md border border-[#d8dee8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:bg-[#f1f5f9]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteChunk(chunk.id)}
                        className="rounded-md border border-[#fecaca] bg-white px-2.5 py-1.5 text-xs font-medium text-[#991b1b] transition hover:bg-[#fff7f7]"
                      >
                        Delete
                      </button>
                    </div>
                  </header>
                  <p className="mt-2 line-clamp-3 text-xs leading-5 text-[#475569]">
                    {chunk.content}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {chunk.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-[#e1e7f0] bg-[#fbfcfe] px-2 py-0.5 text-[11px] font-medium text-[#475569]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <p className="mt-3 text-[11px] text-[#94a3b8]">
                    Source: {chunk.source}
                    {chunk.updated_at ? ` · Updated ${new Date(chunk.updated_at).toLocaleString()}` : null}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="grid content-start gap-3">
          <form
            onSubmit={saveDraft}
            className="rounded-lg border border-[#dfe4ec] bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[#111827]">
                {editingId ? `Editing: ${editingId}` : "Add new chunk"}
              </h2>
              {editingId ? (
                <button
                  type="button"
                  onClick={resetDraft}
                  className="text-xs font-medium text-[#64748b] hover:text-[#111827]"
                >
                  Cancel edit
                </button>
              ) : null}
            </div>

            <div className="mt-4 grid gap-3">
              <label className="grid gap-1 text-xs">
                <span className="font-semibold uppercase tracking-[0.1em] text-[#64748b]">
                  ID (kebab-case, unique)
                </span>
                <input
                  value={draft.id}
                  onChange={(event) => setDraft((current) => ({ ...current, id: event.target.value }))}
                  disabled={Boolean(editingId)}
                  required
                  pattern="[a-z0-9-]+"
                  placeholder="e.g. brevo-react-component"
                  className="rounded-md border border-[#cfd7e3] bg-[#fbfcfe] px-3 py-2 text-sm outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6] disabled:cursor-not-allowed disabled:bg-[#f1f5f9]"
                />
              </label>

              <label className="grid gap-1 text-xs">
                <span className="font-semibold uppercase tracking-[0.1em] text-[#64748b]">Title</span>
                <input
                  value={draft.title}
                  onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                  required
                  className="rounded-md border border-[#cfd7e3] bg-[#fbfcfe] px-3 py-2 text-sm outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6]"
                />
              </label>

              <label className="grid gap-1 text-xs">
                <span className="font-semibold uppercase tracking-[0.1em] text-[#64748b]">Source</span>
                <input
                  value={draft.source}
                  onChange={(event) => setDraft((current) => ({ ...current, source: event.target.value }))}
                  className="rounded-md border border-[#cfd7e3] bg-[#fbfcfe] px-3 py-2 text-sm outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6]"
                />
              </label>

              <label className="grid gap-1 text-xs">
                <span className="font-semibold uppercase tracking-[0.1em] text-[#64748b]">
                  Tags (comma separated)
                </span>
                <input
                  value={draft.tagsText}
                  onChange={(event) => setDraft((current) => ({ ...current, tagsText: event.target.value }))}
                  placeholder="react, typescript, performance"
                  className="rounded-md border border-[#cfd7e3] bg-[#fbfcfe] px-3 py-2 text-sm outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6]"
                />
              </label>

              <label className="grid gap-1 text-xs">
                <span className="font-semibold uppercase tracking-[0.1em] text-[#64748b]">Content</span>
                <textarea
                  value={draft.content}
                  onChange={(event) => setDraft((current) => ({ ...current, content: event.target.value }))}
                  required
                  rows={8}
                  className="min-h-[160px] resize-y rounded-md border border-[#cfd7e3] bg-[#fbfcfe] px-3 py-2 text-sm leading-6 outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6]"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="mt-4 h-10 w-full rounded-md bg-[#176b5d] text-sm font-semibold text-white transition hover:bg-[#115449] disabled:cursor-not-allowed disabled:bg-[#94a3b8]"
            >
              {isSaving ? "Saving…" : editingId ? "Save changes & re-embed" : "Create chunk"}
            </button>

            {error ? (
              <p className="mt-3 rounded-md border border-[#fecaca] bg-[#fff7f7] p-3 text-xs text-[#991b1b]">
                {error}
              </p>
            ) : null}

            <p className="mt-3 text-[11px] leading-4 text-[#94a3b8]">
              Saves compute a new 384-dim embedding via Supabase gte-small and upsert to Supabase
              pgvector. Edits to ids that also exist in <code>resume-chunks.ts</code> get overwritten on
              reindex.
            </p>
          </form>
        </aside>
      </div>
    </main>
  );
}

type UploadResult = {
  indexed: number;
  skipped: number;
  idPrefix: string;
  chunks: Array<{ id: string; title: string }>;
};

type UploadInput = {
  file: File;
  kind: "resume" | "linkedin";
  idPrefix: string;
  extraTags: string;
  replace: boolean;
};

function PdfUploadPanel({
  onUpload,
  onUploaded,
}: {
  onUpload: (input: UploadInput) => Promise<UploadResult>;
  onUploaded: () => void | Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<"resume" | "linkedin">("resume");
  const [file, setFile] = useState<File | null>(null);
  const [extraTags, setExtraTags] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [lastResult, setLastResult] = useState<UploadResult | null>(null);

  const lockedPrefix = activeTab === "resume" ? "resume-pdf" : "linkedin-pdf";

  function switchTab(next: "resume" | "linkedin") {
    setActiveTab(next);
    setFile(null);
    setExtraTags("");
    setStatusMessage("");
    setErrorMessage("");
    setLastResult(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      setErrorMessage("Pick a PDF first.");
      return;
    }
    setIsUploading(true);
    setStatusMessage("");
    setErrorMessage("");
    setLastResult(null);

    try {
      const result = await onUpload({
        file,
        kind: activeTab,
        idPrefix: lockedPrefix,
        extraTags,
        replace: activeTab === "linkedin",
      });
      setLastResult(result);
      setStatusMessage(
        activeTab === "resume"
          ? `Added ${result.indexed} new chunks. Skipped ${result.skipped} duplicates.`
          : `Replaced LinkedIn content with ${result.indexed} chunks.`,
      );
      setFile(null);
      await onUploaded();
    } catch (caughtError) {
      setErrorMessage(
        caughtError instanceof Error ? caughtError.message : "Upload failed.",
      );
    } finally {
      setIsUploading(false);
    }
  }

  const helperText =
    activeTab === "resume"
      ? "Matching ignores case and extra spaces. Reworded or outdated claims can remain, so review the saved chunks after each upload."
      : "Parses your LinkedIn profile PDF export (Profile → More → Save to PDF). Same chunking + embedding pipeline.";

  return (
    <section className="rounded-lg border border-[#dfe4ec] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#64748b]">
            PDF import
          </p>
          <h2 className="text-sm font-semibold text-[#111827]">
            Upload resume or LinkedIn PDF
          </h2>
        </div>
        <div className="flex rounded-md border border-[#d8dee8] bg-[#f8fafc] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => switchTab("resume")}
            className={`rounded-sm px-3 py-1.5 transition ${
              activeTab === "resume"
                ? "bg-white text-[#111827] shadow-sm"
                : "text-[#64748b] hover:text-[#111827]"
            }`}
          >
            Resume
          </button>
          <button
            type="button"
            onClick={() => switchTab("linkedin")}
            className={`rounded-sm px-3 py-1.5 transition ${
              activeTab === "linkedin"
                ? "bg-white text-[#111827] shadow-sm"
                : "text-[#64748b] hover:text-[#111827]"
            }`}
          >
            LinkedIn
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-3">
        <label className="grid gap-1 text-xs">
          <span className="font-semibold uppercase tracking-[0.1em] text-[#64748b]">
            PDF file (max 8 MB)
          </span>
          <input
            key={activeTab}
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => { setFile(event.target.files?.[0] ?? null); event.target.value = ""; }}
            className="cursor-pointer rounded-md border border-dashed border-[#cfd7e3] bg-[#fbfcfe] px-3 py-3 text-sm file:mr-3 file:rounded-md file:border file:border-[#cfd7e3] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#475569]"
          />
          {file ? (
            <span className="text-[11px] text-[#475569]">
              Selected: <strong>{file.name}</strong> ({formatBytesClient(file.size)})
            </span>
          ) : null}
        </label>

        <label className="grid gap-1 text-xs">
          <span className="font-semibold uppercase tracking-[0.1em] text-[#64748b]">
            Extra tags (comma separated)
          </span>
          <input
            value={extraTags}
            onChange={(event) => setExtraTags(event.target.value)}
            placeholder="frontend, react"
            className="rounded-md border border-[#cfd7e3] bg-[#fbfcfe] px-3 py-2 text-sm outline-none transition focus:border-[#176b5d] focus:ring-2 focus:ring-[#b8ddd6]"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2 rounded-md border border-[#e1e7f0] bg-[#fbfcfe] px-3 py-2 text-[11px] text-[#475569]">
          <span className="font-semibold uppercase tracking-[0.1em] text-[#64748b]">
            ID prefix
          </span>
          <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#176b5d]">
            {lockedPrefix}
          </code>
          <span>
            {activeTab === "resume"
              ? "Each PDF adds new content to one shared resume. Existing chunks stay intact."
              : "Re-uploading replaces the previous LinkedIn import."}
          </span>
        </div>

        <button
          type="submit"
          disabled={isUploading || !file}
          className="h-10 rounded-md bg-[#176b5d] text-sm font-semibold text-white transition hover:bg-[#115449] disabled:cursor-not-allowed disabled:bg-[#94a3b8]"
        >
          {isUploading
            ? "Parsing PDF & embedding…"
            : activeTab === "resume"
              ? "Import resume PDF"
              : "Import LinkedIn PDF"}
        </button>

        {statusMessage ? (
          <p className="rounded-md border border-[#b9dfd7] bg-[#eefaf6] p-3 text-xs leading-5 text-[#176b5d]">
            {statusMessage}
          </p>
        ) : null}

        {errorMessage ? (
          <p className="rounded-md border border-[#fecaca] bg-[#fff7f7] p-3 text-xs leading-5 text-[#991b1b]">
            {errorMessage}
          </p>
        ) : null}

        <p className="text-[11px] leading-4 text-[#94a3b8]">{helperText}</p>

        {lastResult && lastResult.chunks.length > 0 ? (
          <details className="rounded-md border border-[#e1e7f0] bg-[#fbfcfe] p-3 text-xs text-[#475569]">
            <summary className="cursor-pointer font-semibold text-[#111827]">
              Indexed chunk ids ({lastResult.chunks.length})
            </summary>
            <ul className="mt-2 grid gap-1">
              {lastResult.chunks.map((chunk) => (
                <li key={chunk.id} className="font-mono">
                  {chunk.id} <span className="text-[#94a3b8]">— {chunk.title}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </form>
    </section>
  );
}

function formatBytesClient(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
