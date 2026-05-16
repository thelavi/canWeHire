import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  getCurrentHistoryId,
  getMessage,
  isLikelyRecruiterEmail,
  listMessageIds,
  type GmailParsedMessage,
} from "@/lib/gmail";
import {
  classifyAll,
  type ClassifiedEmail,
} from "@/lib/email-classifier";
import { upsertSyncState } from "@/lib/gmail-sync-state";
import {
  type Application,
  type ApplicationStatus,
  type TimelineEntry,
} from "@/lib/applications-store";
import { getConfig } from "@/lib/config-store";

let supabase: SupabaseClient | null = null;

function getDb(): SupabaseClient {
  if (supabase) return supabase;
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  }
  supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabase;
}

export type SyncResult = {
  ok: boolean;
  scanned: number;
  recruiterFiltered: number;
  classified: number;
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
  lastHistoryId: string | null;
};

const DEFAULT_QUERY = "newer_than:7d";
const MAX_LIST = 25;

function normalizeCompany(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|gmbh|corp|corporation|sa|pvt|s\.r\.l\.|ag)\b\.?/g, "")
    .replace(/[^\p{Letter}\p{Number}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchUserApplications(userId: string): Promise<Application[]> {
  const { data, error } = await getDb()
    .from("applications")
    .select("*")
    .eq("user_id", userId);
  if (error) throw error;
  return (data ?? []) as Application[];
}

function findMatch(
  apps: Application[],
  classified: ClassifiedEmail,
  emailId: string,
): Application | null {
  // First-pass: same source_email_id wins (idempotent re-sync).
  const byEmail = apps.find((a) => a.source_email_id === emailId);
  if (byEmail) return byEmail;

  if (!classified.company) return null;
  const target = normalizeCompany(classified.company);
  if (!target) return null;

  // Same normalized company, and either role matches or role unset on one side.
  const candidates = apps.filter((a) => normalizeCompany(a.company) === target);
  if (candidates.length === 0) return null;

  const classRole = (classified.role ?? "").toLowerCase();
  if (!classRole) return candidates[0];

  const roleMatch = candidates.find(
    (a) =>
      !a.role ||
      a.role.toLowerCase().includes(classRole) ||
      classRole.includes(a.role.toLowerCase()),
  );
  return roleMatch ?? candidates[0];
}

const STATUS_RANK: Record<ApplicationStatus, number> = {
  applied: 1,
  screening: 2,
  interview: 3,
  offer: 4,
  rejected: 5, // terminal but progresses
  ghosted: 0,
};

function shouldAdvanceStatus(current: ApplicationStatus, next: ApplicationStatus): boolean {
  // Always allow moving to rejected/offer. Otherwise only advance forward.
  if (next === "rejected" || next === "offer") return true;
  return STATUS_RANK[next] > STATUS_RANK[current];
}

async function insertApplication(input: {
  userId: string;
  company: string;
  role: string | null;
  status: ApplicationStatus;
  source: "applied_directly" | "referral_hr";
  appliedAt: string;
  sourceEmailId: string;
  sourceThreadId: string;
  note: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const timeline: TimelineEntry[] = [
    { at: now, status: input.status, note: input.note },
  ];
  const { error } = await getDb()
    .from("applications")
    .insert({
      user_id: input.userId,
      company: input.company,
      role: input.role,
      status: input.status,
      source: input.source,
      applied_at: input.appliedAt,
      source_email_id: input.sourceEmailId,
      source_thread_id: input.sourceThreadId,
      timeline,
    });
  if (error && !error.message.includes("duplicate")) {
    throw error;
  }
}

async function updateApplicationStatus(
  app: Application,
  next: ApplicationStatus,
  emailId: string,
  threadId: string,
  note: string,
): Promise<void> {
  const advance = shouldAdvanceStatus(app.status, next);
  const newStatus = advance ? next : app.status;
  const timeline: TimelineEntry[] = advance
    ? [...app.timeline, { at: new Date().toISOString(), status: next, note }]
    : app.timeline;
  const patch: Record<string, unknown> = {
    timeline,
    source_email_id: app.source_email_id ?? emailId,
    source_thread_id: app.source_thread_id ?? threadId,
  };
  if (advance) patch.status = newStatus;
  const { error } = await getDb().from("applications").update(patch).eq("id", app.id);
  if (error) throw error;
}

export async function runGmailSync(userId: string): Promise<SyncResult> {
  const errors: string[] = [];
  const result: SyncResult = {
    ok: true,
    scanned: 0,
    recruiterFiltered: 0,
    classified: 0,
    created: 0,
    updated: 0,
    skipped: 0,
    errors,
    lastHistoryId: null,
  };

  const query = (await getConfig("gmail_sync_query")) ?? DEFAULT_QUERY;

  let refs;
  try {
    refs = await listMessageIds(userId, query, MAX_LIST);
  } catch (error) {
    const message = error instanceof Error ? error.message : "list_failed";
    await upsertSyncState({ user_id: userId, last_error: message.slice(0, 500) });
    return { ...result, ok: false, errors: [message] };
  }
  result.scanned = refs.length;

  // Fetch all messages in parallel (Gmail tolerates concurrent reads).
  const fetched = await Promise.all(
    refs.map(async (ref) => {
      try {
        const msg = await getMessage(userId, ref.id);
        return { ok: true as const, msg };
      } catch (error) {
        const message = error instanceof Error ? error.message : "get_failed";
        return { ok: false as const, id: ref.id, message };
      }
    }),
  );
  const parsed: GmailParsedMessage[] = [];
  for (const f of fetched) {
    if (f.ok) {
      if (f.msg) parsed.push(f.msg);
    } else {
      errors.push(`${f.id}: ${f.message}`);
    }
  }

  const recruiterMsgs = parsed.filter(isLikelyRecruiterEmail);
  result.recruiterFiltered = recruiterMsgs.length;

  if (recruiterMsgs.length === 0) {
    const historyId = await getCurrentHistoryId(userId);
    await upsertSyncState({
      user_id: userId,
      last_history_id: historyId,
      last_synced_at: new Date().toISOString(),
      last_error: null,
      needs_reauth: false,
    });
    result.lastHistoryId = historyId;
    return result;
  }

  let classified: ClassifiedEmail[];
  try {
    classified = await classifyAll(recruiterMsgs);
  } catch (error) {
    const message = error instanceof Error ? error.message : "classify_failed";
    errors.push(message);
    await upsertSyncState({
      user_id: userId,
      last_error: message.slice(0, 500),
      last_synced_at: new Date().toISOString(),
    });
    return { ...result, ok: false };
  }
  result.classified = classified.length;

  const apps = await fetchUserApplications(userId);
  const msgById = new Map(recruiterMsgs.map((m) => [m.id, m]));

  for (const c of classified) {
    const msg = msgById.get(c.id);
    if (!msg) {
      result.skipped += 1;
      continue;
    }
    if (c.skip || !c.company) {
      result.skipped += 1;
      continue;
    }

    try {
      const match = findMatch(apps, c, c.id);
      const note = `${msg.subject?.slice(0, 120) ?? ""}`.trim();

      if (match) {
        await updateApplicationStatus(
          match,
          c.status ?? "applied",
          c.id,
          msg.threadId,
          note,
        );
        result.updated += 1;
      } else {
        const appliedAt =
          c.applied_at ??
          (msg.internalDate
            ? new Date(Number(msg.internalDate)).toISOString().slice(0, 10)
            : new Date().toISOString().slice(0, 10));
        await insertApplication({
          userId,
          company: c.company,
          role: c.role ?? null,
          status: c.status ?? "applied",
          source: c.source === "referral_hr" ? "referral_hr" : "applied_directly",
          appliedAt,
          sourceEmailId: c.id,
          sourceThreadId: msg.threadId,
          note,
        });
        result.created += 1;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "upsert_failed";
      errors.push(`${c.id}: ${message}`);
    }
  }

  const historyId = await getCurrentHistoryId(userId);
  result.lastHistoryId = historyId;

  await upsertSyncState({
    user_id: userId,
    last_history_id: historyId,
    last_synced_at: new Date().toISOString(),
    last_error: errors.length > 0 ? errors.slice(0, 3).join(" | ").slice(0, 500) : null,
    needs_reauth: false,
  });

  return result;
}

export type { SyncState } from "@/lib/gmail-sync-state";
