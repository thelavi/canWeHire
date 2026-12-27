import { requireAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import {
  isSupabaseVectorStoreConfigured,
  listResumeChunks,
  upsertResumeChunks,
} from "@/lib/supabase-vector-store";

import { newResumeChunks, resumeSegments } from "@/lib/resume-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAX_CHUNK_CHARS = 900;
const MIN_CHUNK_CHARS = 80;

type UploadKind = "resume" | "linkedin" | "other";

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  if (!isSupabaseVectorStoreConfigured()) {
    return NextResponse.json(
      { error: "Supabase env vars missing." },
      { status: 400 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Field 'file' missing or not a file." }, { status: 400 });
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
  }

  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: `PDF too large (${formatBytes(file.size)}). Max ${formatBytes(MAX_PDF_BYTES)}.` },
      { status: 413 },
    );
  }

  const lowerName = (file.name ?? "").toLowerCase();
  if (!lowerName.endsWith(".pdf") && file.type !== "application/pdf") {
    return NextResponse.json({ error: "Only PDF files are supported." }, { status: 415 });
  }

  const kindField = (form.get("kind")?.toString() ?? "resume").toLowerCase();
  const kind: UploadKind = ["resume", "linkedin", "other"].includes(kindField)
    ? (kindField as UploadKind)
    : "resume";

  const fixedPrefix: Partial<Record<UploadKind, string>> = {
    resume: "resume-pdf",
    linkedin: "linkedin-pdf",
  };

  const requestedPrefix = (form.get("idPrefix")?.toString().trim() || `${kind}-pdf`)
    .replace(/[^a-z0-9-]+/gi, "-")
    .toLowerCase();

  const idPrefix = fixedPrefix[kind] ?? requestedPrefix;
  const replaceExisting = kind === "linkedin" ||
    (kind === "other" && form.get("replace") === "true");
  const sourceLabel = form.get("source")?.toString().trim() || file.name || `${kind}.pdf`;
  const extraTags = (form.get("tags")?.toString() ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

  let text: string;
  try {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const pdf = await getDocumentProxy(buffer);
    const result = await extractText(pdf, { mergePages: true });
    text = Array.isArray(result.text) ? result.text.join("\n\n") : result.text;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to parse PDF.";
    return NextResponse.json({ error: `PDF parse failed: ${message}` }, { status: 400 });
  }

  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/[\t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalized) {
    return NextResponse.json(
      { error: "Could not extract any text from this PDF. Try OCR or paste content manually." },
      { status: 422 },
    );
  }

  const segments = kind === "resume" ? resumeSegments(normalized) : chunkText(normalized);
  if (segments.length === 0) {
    return NextResponse.json(
      { error: "PDF text too short or unsegmentable. Add content manually instead." },
      { status: 422 },
    );
  }

  const baseTags = defaultTagsForKind(kind);
  const chunks = segments.map((content, index) => ({
    id: `${idPrefix}-${String(index + 1).padStart(2, "0")}`,
    title: deriveTitle(content, kind, index + 1),
    content,
    source: sourceLabel,
    tags: dedupe([...baseTags, ...extraTags]),
  }));
  let indexed: Array<{ id: string; title: string }>;
  try {
    const pending = kind === "resume"
      ? newResumeChunks(chunks, await listResumeChunks())
      : chunks;
    const saved = pending.length
      ? await upsertResumeChunks(pending, { ignoreDuplicates: kind === "resume" })
      : [];
    indexed = saved.map(({ id, title }) => ({ id, title }));
    // Never delete the prior resume before successful inference and upsert.
    if (replaceExisting) await deleteByPrefix(idPrefix, new Set(chunks.map(({ id }) => id)));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Embedding upsert failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({
    indexed: indexed.length,
    skipped: chunks.length - indexed.length,
    kind,
    idPrefix,
    chunks: indexed,
  });
}

async function deleteByPrefix(idPrefix: string, preserveIds: Set<string>) {
  const { deleteResumeChunk } = await import("@/lib/supabase-vector-store");
  const rows = await listResumeChunks();
  const targets = rows.filter((row) => row.id.startsWith(`${idPrefix}-`) && !preserveIds.has(row.id));
  for (const row of targets) {
    await deleteResumeChunk(row.id);
  }
}

function chunkText(input: string): string[] {
  const paragraphs = input
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = "";

  for (const paragraph of paragraphs) {
    if (paragraph.length > MAX_CHUNK_CHARS) {
      flushBuffer();
      for (const piece of splitLongParagraph(paragraph)) {
        chunks.push(piece);
      }
      continue;
    }

    if ((buffer.length + paragraph.length + 2) > MAX_CHUNK_CHARS) {
      flushBuffer();
    }

    buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
  }

  flushBuffer();

  return chunks.filter((chunk) => chunk.length >= MIN_CHUNK_CHARS);

  function flushBuffer() {
    if (buffer.trim().length > 0) {
      chunks.push(buffer.trim());
      buffer = "";
    }
  }
}

function splitLongParagraph(paragraph: string): string[] {
  const sentences = paragraph.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? [paragraph];
  const pieces: string[] = [];
  let buffer = "";

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (trimmed.length > MAX_CHUNK_CHARS) {
      if (buffer) {
        pieces.push(buffer);
        buffer = "";
      }
      for (let cursor = 0; cursor < trimmed.length; cursor += MAX_CHUNK_CHARS) {
        pieces.push(trimmed.slice(cursor, cursor + MAX_CHUNK_CHARS));
      }
      continue;
    }

    if ((buffer.length + trimmed.length + 1) > MAX_CHUNK_CHARS) {
      pieces.push(buffer);
      buffer = trimmed;
    } else {
      buffer = buffer ? `${buffer} ${trimmed}` : trimmed;
    }
  }

  if (buffer) pieces.push(buffer);
  return pieces;
}

function deriveTitle(content: string, kind: UploadKind, index: number) {
  const firstLine = content.split("\n")[0]?.trim() ?? "";
  const candidate = firstLine.length >= 8 && firstLine.length <= 80 ? firstLine : null;
  const prefix = kind === "linkedin" ? "LinkedIn" : kind === "resume" ? "Resume" : "Document";
  if (candidate) {
    return `${prefix} - ${candidate.replace(/[•·–—-]+\s*$/g, "").trim()}`;
  }
  return `${prefix} section ${index}`;
}

function defaultTagsForKind(kind: UploadKind): string[] {
  if (kind === "resume") return ["resume", "pdf-import"];
  if (kind === "linkedin") return ["linkedin", "profile", "pdf-import"];
  return ["pdf-import"];
}

function dedupe(items: string[]): string[] {
  return Array.from(new Set(items.map((item) => item.toLowerCase()))).filter(Boolean);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
