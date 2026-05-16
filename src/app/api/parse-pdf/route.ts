import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAX_OUTPUT_CHARS = 40000;
const PARSE_RATE_LIMIT = { limit: 12, windowMs: 5 * 60 * 1000 };

export async function POST(request: Request) {
  const clientKey = getClientKey(request);
  const rate = checkRateLimit(`parse-pdf:${clientKey}`, PARSE_RATE_LIMIT);
  if (!rate.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Rate limit hit. Wait a moment and try again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSeconds),
          "X-RateLimit-Limit": String(PARSE_RATE_LIMIT.limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(Math.ceil(rate.resetAt / 1000)),
        },
      },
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
      { error: `PDF too large. Max ${(MAX_PDF_BYTES / (1024 * 1024)).toFixed(0)} MB.` },
      { status: 413 },
    );
  }

  const lowerName = (file.name ?? "").toLowerCase();
  if (!lowerName.endsWith(".pdf") && file.type !== "application/pdf") {
    return NextResponse.json({ error: "Only PDF files are supported." }, { status: 415 });
  }

  let text: string;
  let pageCount = 0;
  try {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const pdf = await getDocumentProxy(buffer);
    pageCount = pdf.numPages ?? 0;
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
      { error: "Could not extract any text. Scanned PDFs need OCR — paste content manually." },
      { status: 422 },
    );
  }

  return NextResponse.json({
    text: normalized.slice(0, MAX_OUTPUT_CHARS),
    chars: normalized.length,
    pages: pageCount,
    fileName: file.name,
    truncated: normalized.length > MAX_OUTPUT_CHARS,
  });
}
