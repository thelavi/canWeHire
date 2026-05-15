import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let supabase: SupabaseClient | null = null;

function getClient(): SupabaseClient {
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

// Display order on the Kanban (left → right).
// Funnel first, terminal negative outcomes in the middle, offer as the
// celebration column at the end.
export const APPLICATION_STATUSES = [
  "applied",
  "screening",
  "interview",
  "rejected",
  "ghosted",
  "offer",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_SOURCES = [
  "applied_directly",
  "referral_employee",
  "referral_hr",
] as const;
export type ApplicationSource = (typeof APPLICATION_SOURCES)[number];

export type TimelineEntry = {
  at: string; // ISO timestamp
  status: ApplicationStatus;
  note?: string;
};

export type Application = {
  id: string;
  user_id: string;
  company: string;
  role: string | null;
  status: ApplicationStatus;
  source: ApplicationSource;
  referrer_name: string | null;
  referrer_contact: string | null;
  applied_at: string; // date YYYY-MM-DD
  last_update: string; // ISO
  notes: string | null;
  job_link: string | null;
  source_email_id: string | null;
  source_thread_id: string | null;
  timeline: TimelineEntry[];
  created_at: string;
};

export type CreateApplicationInput = {
  userId: string;
  company: string;
  role?: string;
  status?: ApplicationStatus;
  source?: ApplicationSource;
  referrerName?: string;
  referrerContact?: string;
  appliedAt?: string;
  notes?: string;
  jobLink?: string;
};

export type UpdateApplicationInput = {
  company?: string;
  role?: string | null;
  status?: ApplicationStatus;
  source?: ApplicationSource;
  referrerName?: string | null;
  referrerContact?: string | null;
  appliedAt?: string;
  notes?: string | null;
  jobLink?: string | null;
  statusNote?: string; // appended to timeline on status change
};

function normalize(row: Record<string, unknown>): Application {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    company: row.company as string,
    role: (row.role as string | null) ?? null,
    status: row.status as ApplicationStatus,
    source: row.source as ApplicationSource,
    referrer_name: (row.referrer_name as string | null) ?? null,
    referrer_contact: (row.referrer_contact as string | null) ?? null,
    applied_at: row.applied_at as string,
    last_update: row.last_update as string,
    notes: (row.notes as string | null) ?? null,
    job_link: (row.job_link as string | null) ?? null,
    source_email_id: (row.source_email_id as string | null) ?? null,
    source_thread_id: (row.source_thread_id as string | null) ?? null,
    timeline: Array.isArray(row.timeline) ? (row.timeline as TimelineEntry[]) : [],
    created_at: row.created_at as string,
  };
}

export async function listApplications(userId: string): Promise<Application[]> {
  const { data, error } = await getClient()
    .from("applications")
    .select("*")
    .eq("user_id", userId)
    .order("last_update", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => normalize(r as Record<string, unknown>));
}

export async function createApplication(
  input: CreateApplicationInput,
): Promise<Application> {
  const status = input.status ?? "applied";
  const now = new Date().toISOString();
  const timeline: TimelineEntry[] = [
    { at: now, status, note: "Created" },
  ];

  const { data, error } = await getClient()
    .from("applications")
    .insert({
      user_id: input.userId,
      company: input.company.trim(),
      role: input.role?.trim() || null,
      status,
      source: input.source ?? "applied_directly",
      referrer_name: input.referrerName?.trim() || null,
      referrer_contact: input.referrerContact?.trim() || null,
      applied_at: input.appliedAt ?? new Date().toISOString().slice(0, 10),
      notes: input.notes?.trim() || null,
      job_link: input.jobLink?.trim() || null,
      timeline,
    })
    .select("*")
    .single();
  if (error) throw error;
  return normalize(data as Record<string, unknown>);
}

export async function updateApplication(
  userId: string,
  id: string,
  input: UpdateApplicationInput,
): Promise<Application | null> {
  const { data: existing, error: fetchError } = await getClient()
    .from("applications")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (fetchError) throw fetchError;
  if (!existing) return null;

  const current = normalize(existing as Record<string, unknown>);
  const patch: Record<string, unknown> = {};
  if (input.company !== undefined) patch.company = input.company.trim();
  if (input.role !== undefined) patch.role = input.role?.trim() || null;
  if (input.source !== undefined) patch.source = input.source;
  if (input.referrerName !== undefined)
    patch.referrer_name = input.referrerName?.trim() || null;
  if (input.referrerContact !== undefined)
    patch.referrer_contact = input.referrerContact?.trim() || null;
  if (input.appliedAt !== undefined) patch.applied_at = input.appliedAt;
  if (input.notes !== undefined) patch.notes = input.notes?.trim() || null;
  if (input.jobLink !== undefined) patch.job_link = input.jobLink?.trim() || null;

  let nextTimeline = current.timeline;
  if (input.status !== undefined && input.status !== current.status) {
    patch.status = input.status;
    nextTimeline = [
      ...current.timeline,
      {
        at: new Date().toISOString(),
        status: input.status,
        note: input.statusNote,
      },
    ];
    patch.timeline = nextTimeline;
  }

  if (Object.keys(patch).length === 0) return current;

  const { data, error } = await getClient()
    .from("applications")
    .update(patch)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) throw error;
  return normalize(data as Record<string, unknown>);
}

export async function deleteApplication(userId: string, id: string): Promise<boolean> {
  const { error, count } = await getClient()
    .from("applications")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw error;
  return (count ?? 0) > 0;
}
