"use client";

import { useRef, useState } from "react";

type ParsedPayload = {
  text: string;
  chars: number;
  pages: number;
  fileName: string;
  truncated: boolean;
};

type UploadedSource = {
  kind: "resume" | "linkedin";
  fileName: string;
  pages: number;
  chars: number;
  text: string;
};

type Props = Readonly<{
  open: boolean;
  onClose: () => void;
  onApply: (combinedText: string, sources: UploadedSource[]) => void;
}>;

export function ResumeUploadModal({ open, onClose, onApply }: Props) {
  const [resume, setResume] = useState<UploadedSource | null>(null);
  const [linkedin, setLinkedin] = useState<UploadedSource | null>(null);
  const [busy, setBusy] = useState<"resume" | "linkedin" | null>(null);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setResume(null);
    setLinkedin(null);
    setError(null);
    setBusy(null);
  }

  async function parsePdf(file: File): Promise<ParsedPayload> {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/parse-pdf", { method: "POST", body: form });
    const json = (await res.json()) as ParsedPayload & { error?: string };
    if (!res.ok) {
      throw new Error(json.error ?? `HTTP ${res.status}`);
    }
    return json;
  }

  async function handleFile(kind: "resume" | "linkedin", file: File) {
    setError(null);
    setBusy(kind);
    try {
      const parsed = await parsePdf(file);
      const source: UploadedSource = {
        kind,
        fileName: parsed.fileName,
        pages: parsed.pages,
        chars: parsed.chars,
        text: parsed.text,
      };
      if (kind === "resume") setResume(source);
      else setLinkedin(source);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Parse failed.");
    } finally {
      setBusy(null);
    }
  }

  function buildCombined(): string {
    const parts: string[] = [];
    if (resume) parts.push(resume.text);
    if (linkedin) parts.push(`## LinkedIn Profile\n\n${linkedin.text}`);
    return parts.join("\n\n");
  }

  function handleApply() {
    if (!resume && !linkedin) {
      setError("Upload at least one PDF.");
      return;
    }
    const combined = buildCombined();
    const sources: UploadedSource[] = [];
    if (resume) sources.push(resume);
    if (linkedin) sources.push(linkedin);
    onApply(combined, sources);
    reset();
    onClose();
  }

  function handleClose() {
    reset();
    onClose();
  }

  if (!open) return null;

  return (
    <button
      type="button"
      aria-label="Close modal"
      onClick={handleClose}
      className="fixed inset-0 z-50 flex cursor-default items-center justify-center bg-black/50 p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="grid w-full max-w-xl cursor-default gap-4 rounded-xl bg-white p-6 text-left shadow-2xl"
      >
        <header className="grid gap-1">
          <h2 className="text-xl font-semibold text-[#111827]">
            Try the matcher with your own candidate
          </h2>
          <p className="text-sm text-[#64748b]">
            Drop a resume PDF (and optionally a LinkedIn profile PDF). Text is parsed in
            your browser session only — <strong>nothing is saved to our database</strong>.
          </p>
        </header>

        <DropZone
          label="Resume PDF"
          accept=".pdf,application/pdf"
          source={resume}
          onChange={(file) => handleFile("resume", file)}
          onClear={() => setResume(null)}
          busy={busy === "resume"}
          tone="primary"
        />

        <DropZone
          label="LinkedIn PDF (optional)"
          hint="Export from linkedin.com → More → Save to PDF"
          accept=".pdf,application/pdf"
          source={linkedin}
          onChange={(file) => handleFile("linkedin", file)}
          onClear={() => setLinkedin(null)}
          busy={busy === "linkedin"}
          tone="secondary"
        />

        {error ? (
          <p className="rounded border border-[#fca5a5] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#64748b]">
            Sent to LLM provider for scoring only. Cleared on refresh.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-md border border-[#d8dee8] bg-white px-3 py-2 text-sm font-medium text-[#475569] hover:bg-[#f1f5f9]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!resume && !linkedin}
              className="rounded-md bg-[#176b5d] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#115449] disabled:cursor-not-allowed disabled:bg-[#94a3b8]"
            >
              Use this candidate
            </button>
          </div>
        </div>
      </div>
    </button>
  );
}

function DropZone({
  label,
  hint,
  accept,
  source,
  onChange,
  onClear,
  busy,
  tone,
}: Readonly<{
  label: string;
  hint?: string;
  accept: string;
  source: UploadedSource | null;
  onChange: (file: File) => void;
  onClear: () => void;
  busy: boolean;
  tone: "primary" | "secondary";
}>) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isOver, setIsOver] = useState(false);

  const borderClass = isOver
    ? "border-[#176b5d] bg-[#ecfdf5]"
    : tone === "primary"
      ? "border-[#cbd5e1] bg-[#f8fafc]"
      : "border-[#e2e8f0] bg-white";

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-[#111827]">{label}</label>
        {source ? (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-[#b91c1c] hover:underline"
          >
            Remove
          </button>
        ) : null}
      </div>

      {source ? (
        <div className="grid gap-1 rounded-lg border border-[#bbf7d0] bg-[#f0fdf4] p-3">
          <p className="text-sm font-semibold text-[#166534]">{source.fileName}</p>
          <p className="text-xs text-[#15803d]">
            {source.pages} pages · {source.chars.toLocaleString()} chars
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsOver(true);
          }}
          onDragLeave={() => setIsOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) onChange(file);
          }}
          className={`grid cursor-pointer place-items-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center transition ${borderClass} disabled:opacity-50`}
          disabled={busy}
        >
          {busy ? (
            <p className="text-sm text-[#64748b]">Parsing…</p>
          ) : (
            <>
              <p className="text-sm font-medium text-[#475569]">
                Drop PDF here or click to browse
              </p>
              {hint ? <p className="text-xs text-[#94a3b8]">{hint}</p> : null}
            </>
          )}
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onChange(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
