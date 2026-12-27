import Groq from "groq-sdk";
import { getConfig } from "@/lib/config-store";
import type {
  ApplicationSource,
  ApplicationStatus,
} from "@/lib/applications-store";
import type { GmailParsedMessage } from "@/lib/gmail";

const MODEL = "llama-3.3-70b-versatile";
const BATCH_SIZE = 10;

export type ClassifiedEmail = {
  id: string;
  skip: boolean;
  skip_reason?: string;
  company?: string;
  role?: string | null;
  status?: ApplicationStatus;
  source?: ApplicationSource;
  applied_at?: string; // YYYY-MM-DD
  confidence?: "low" | "medium" | "high";
};

const SYSTEM_PROMPT = `You classify recruiting emails into structured job application records.

For each email, decide:
1. Is this actually a recruiting email about a real job opportunity for the candidate? (skip newsletters, marketing, generic blasts, "we found this for you", "X jobs match", calendar invites with no role context, etc.)
2. If yes, extract: company, role, status, source, applied_at, confidence.

Status values (pick one):
- applied       (application received / submitted)
- screening     (recruiter call scheduled, take-home, phone screen)
- interview     (on-site, tech interview, panel, loop)
- offer         (verbal/written offer extended)
- rejected      (regret / not moving forward / position closed)
- ghosted       (no response in 60+ days — rare from email alone)

Source values (pick one):
- applied_directly  (candidate applied via company site or job board)
- referral_hr       (recruiter / HR reached out first — cold outreach)

Output strictly a JSON array. Each element must have:
{ "id": string, "skip": boolean, "skip_reason"?: string,
  "company"?: string, "role"?: string|null, "status"?: string,
  "source"?: string, "applied_at"?: "YYYY-MM-DD",
  "confidence"?: "low"|"medium"|"high" }

Return ONLY the JSON array. No prose, no markdown fences, no explanations.`;

function buildBatchPayload(messages: GmailParsedMessage[]) {
  return messages.map((m) => ({
    id: m.id,
    from: m.from,
    domain: m.fromDomain,
    subject: m.subject,
    snippet: m.snippet,
    body_excerpt: m.bodyText.slice(0, 600),
    received: new Date(Number(m.internalDate || 0)).toISOString().slice(0, 10),
  }));
}

function safeParseJsonArray(raw: string): unknown[] {
  let cleaned = raw.trim();
  // Strip code fences if model added them.
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  // Find first '[' and last ']'.
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalize(item: unknown): ClassifiedEmail | null {
  if (!item || typeof item !== "object") return null;
  const obj = item as Record<string, unknown>;
  if (typeof obj.id !== "string") return null;

  const skip = obj.skip === true;
  if (skip) {
    return {
      id: obj.id,
      skip: true,
      skip_reason: typeof obj.skip_reason === "string" ? obj.skip_reason : undefined,
    };
  }

  const status =
    obj.status === "applied" ||
    obj.status === "screening" ||
    obj.status === "interview" ||
    obj.status === "offer" ||
    obj.status === "rejected" ||
    obj.status === "ghosted"
      ? (obj.status as ApplicationStatus)
      : "applied";

  const source =
    obj.source === "referral_hr" ? "referral_hr" : "applied_directly";

  const confidence =
    obj.confidence === "high" || obj.confidence === "medium" || obj.confidence === "low"
      ? (obj.confidence as "low" | "medium" | "high")
      : "low";

  const appliedAt = typeof obj.applied_at === "string" ? obj.applied_at : undefined;

  return {
    id: obj.id,
    skip: false,
    company: typeof obj.company === "string" ? obj.company.trim() : undefined,
    role: typeof obj.role === "string" ? obj.role.trim() : null,
    status,
    source,
    applied_at: appliedAt,
    confidence,
  };
}

async function getClient(): Promise<Groq> {
  const key =
    (await getConfig("grok_api_key")) ?? (await getConfig("groq_api_key"));
  if (!key) {
    throw new Error(
      "Groq API key not configured. Add `grok_api_key` via /admin/settings.",
    );
  }
  return new Groq({ apiKey: key });
}

export async function classifyBatch(
  messages: GmailParsedMessage[],
): Promise<ClassifiedEmail[]> {
  if (messages.length === 0) return [];

  const groq = await getClient();
  const payload = buildBatchPayload(messages);

  const completion = await groq.chat.completions.create({
    model: MODEL,
    temperature: 0,
    max_tokens: 1024,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content:
          `Classify the following ${payload.length} emails. ` +
          `Return only a JSON object of the form {"results": [...]} where the array follows the schema. ` +
          `Emails:\n${JSON.stringify(payload, null, 2)}`,
      },
    ],
  });

  const content = completion.choices[0]?.message?.content ?? "";
  // Groq json_object returns an object; expect { results: [...] }.
  let arr: unknown[] = [];
  try {
    const parsed = JSON.parse(content) as { results?: unknown };
    if (Array.isArray(parsed.results)) {
      arr = parsed.results;
    } else if (Array.isArray(parsed)) {
      arr = parsed as unknown[];
    }
  } catch {
    arr = safeParseJsonArray(content);
  }

  const out: ClassifiedEmail[] = [];
  const idsSeen = new Set<string>();
  for (const item of arr) {
    const normalized = normalize(item);
    if (normalized && !idsSeen.has(normalized.id)) {
      out.push(normalized);
      idsSeen.add(normalized.id);
    }
  }

  // Fallback: emails not in classifier output → mark skip so we move on.
  for (const m of messages) {
    if (!idsSeen.has(m.id)) {
      out.push({ id: m.id, skip: true, skip_reason: "llm_omitted" });
    }
  }

  return out;
}

export async function classifyAll(
  messages: GmailParsedMessage[],
): Promise<ClassifiedEmail[]> {
  const all: ClassifiedEmail[] = [];
  for (let i = 0; i < messages.length; i += BATCH_SIZE) {
    const batch = messages.slice(i, i + BATCH_SIZE);
    try {
      const results = await classifyBatch(batch);
      all.push(...results);
    } catch (error) {
      // Mark whole batch skipped on failure rather than crash the whole sync.
      const reason = error instanceof Error ? error.message : "classifier_failed";
      for (const m of batch) {
        all.push({ id: m.id, skip: true, skip_reason: reason.slice(0, 100) });
      }
    }
  }
  return all;
}
