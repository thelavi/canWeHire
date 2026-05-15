import { getFreshAccessToken } from "@/lib/oauth-tokens-store";

const GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

/**
 * Sender domains that strongly indicate recruiter / ATS traffic.
 * Match is suffix-based: `from` ends with any of these after `@`.
 */
const ATS_DOMAINS = [
  "greenhouse.io",
  "lever.co",
  "ashbyhq.com",
  "workday.com",
  "myworkday.com",
  "myworkdayjobs.com",
  "smartrecruiters.com",
  "jobvite.com",
  "breezy.hr",
  "taleo.net",
  "successfactors.com",
  "bamboohr.com",
  "recruitee.com",
  "freshteam.com",
  "personio.de",
  "personio.com",
  "ripplinghire.com",
  "hire.lever.co",
  "rippling.com",
  "applytojob.com",
  "icims.com",
  "ultipro.com",
  "linkedin.com",
  "naukri.com",
  "indeed.com",
  "instahyre.com",
  "hirist.com",
  "hirect.com",
  "wellfound.com",
  "angel.co",
];

const KEYWORD_REGEX =
  /\b(application|applied|interview|interviewing|recruiter|position|opportunity|hiring|offer|onsite|technical screen|phone screen|moving forward|unfortunately|next steps|rejection|role)\b/i;

export type GmailMessageRef = { id: string; threadId: string };

export type GmailParsedMessage = {
  id: string;
  threadId: string;
  historyId: string | null;
  internalDate: string; // unix ms
  from: string;
  fromDomain: string;
  to: string;
  subject: string;
  snippet: string;
  bodyText: string;
};

type RawHeader = { name: string; value: string };
type RawPart = {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: RawPart[];
  headers?: RawHeader[];
};
type RawMessage = {
  id: string;
  threadId: string;
  historyId?: string;
  internalDate?: string;
  snippet?: string;
  payload?: RawPart & { headers?: RawHeader[] };
};

async function gmailFetch(
  accessToken: string,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  return fetch(`${GMAIL_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function listMessageIds(
  userId: string,
  query: string,
  maxResults: number = 50,
): Promise<GmailMessageRef[]> {
  const accessToken = await getFreshAccessToken(userId);
  if (!accessToken) throw new Error("No Gmail access token");

  const params = new URLSearchParams({
    q: query,
    maxResults: String(Math.min(maxResults, 500)),
  });
  const res = await gmailFetch(accessToken, `/messages?${params}`);
  if (!res.ok) {
    throw new Error(`Gmail list failed: ${res.status} ${await res.text()}`);
  }
  const json = (await res.json()) as {
    messages?: GmailMessageRef[];
    resultSizeEstimate?: number;
  };
  return json.messages ?? [];
}

function findHeader(headers: RawHeader[] | undefined, name: string): string {
  const target = name.toLowerCase();
  const match = headers?.find((h) => h.name.toLowerCase() === target);
  return match?.value ?? "";
}

function decodeBase64Url(s: string): string {
  // Gmail returns base64url with possible padding loss.
  const padded = s + "=".repeat((4 - (s.length % 4)) % 4);
  const std = padded.replace(/-/g, "+").replace(/_/g, "/");
  try {
    return Buffer.from(std, "base64").toString("utf8");
  } catch {
    return "";
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractBodyText(part: RawPart | undefined): string {
  if (!part) return "";
  const direct = part.body?.data;
  if (direct && part.mimeType?.startsWith("text/plain")) {
    return decodeBase64Url(direct);
  }
  if (direct && part.mimeType?.startsWith("text/html")) {
    return stripHtml(decodeBase64Url(direct));
  }
  if (Array.isArray(part.parts)) {
    // Prefer text/plain over text/html if available.
    const plain = part.parts.find((p) => p.mimeType?.startsWith("text/plain"));
    if (plain) {
      const t = extractBodyText(plain);
      if (t) return t;
    }
    for (const child of part.parts) {
      const t = extractBodyText(child);
      if (t) return t;
    }
  }
  return "";
}

export async function getMessage(
  userId: string,
  id: string,
): Promise<GmailParsedMessage | null> {
  const accessToken = await getFreshAccessToken(userId);
  if (!accessToken) return null;

  const res = await gmailFetch(
    accessToken,
    `/messages/${id}?format=full`,
  );
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`Gmail get failed: ${res.status}`);
  }
  const raw = (await res.json()) as RawMessage;
  const headers = raw.payload?.headers;
  const from = findHeader(headers, "From");
  const to = findHeader(headers, "To");
  const subject = findHeader(headers, "Subject");

  const fromDomain = (from.match(/<([^>]+)>/)?.[1] ?? from)
    .split("@")[1]
    ?.split(">")[0]
    ?.trim()
    .toLowerCase() ?? "";

  const bodyText = extractBodyText(raw.payload);

  return {
    id: raw.id,
    threadId: raw.threadId,
    historyId: raw.historyId ?? null,
    internalDate: raw.internalDate ?? "",
    from,
    fromDomain,
    to,
    subject,
    snippet: raw.snippet ?? "",
    bodyText: bodyText.slice(0, 2000),
  };
}

export function isLikelyRecruiterEmail(msg: GmailParsedMessage): boolean {
  const domainHit = ATS_DOMAINS.some(
    (d) => msg.fromDomain === d || msg.fromDomain.endsWith(`.${d}`),
  );
  if (domainHit) return true;

  // Otherwise need both keyword in subject AND a corporate domain (not personal mail).
  const personalDomains = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com"];
  const isCorporate = msg.fromDomain && !personalDomains.includes(msg.fromDomain);
  return Boolean(isCorporate && KEYWORD_REGEX.test(msg.subject));
}

export async function getCurrentHistoryId(userId: string): Promise<string | null> {
  const accessToken = await getFreshAccessToken(userId);
  if (!accessToken) return null;
  const res = await gmailFetch(accessToken, "/profile");
  if (!res.ok) return null;
  const json = (await res.json()) as { historyId?: string };
  return json.historyId ?? null;
}
