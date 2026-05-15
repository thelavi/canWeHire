"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import {
  APPLICATION_SOURCES,
  APPLICATION_STATUSES,
  createApplication,
  deleteApplication,
  type ApplicationSource,
  type ApplicationStatus,
  updateApplication,
} from "@/lib/applications-store";

async function requireAdminId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "admin") {
    throw new Error("Unauthorized");
  }
  return session.user.id;
}

export type ApplicationActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

function parseStatus(raw: FormDataEntryValue | null): ApplicationStatus {
  const s = String(raw ?? "applied");
  if ((APPLICATION_STATUSES as readonly string[]).includes(s)) {
    return s as ApplicationStatus;
  }
  return "applied";
}

function parseSource(raw: FormDataEntryValue | null): ApplicationSource {
  const s = String(raw ?? "applied_directly");
  if ((APPLICATION_SOURCES as readonly string[]).includes(s)) {
    return s as ApplicationSource;
  }
  return "applied_directly";
}

export async function createApplicationAction(
  _prev: ApplicationActionResult | null,
  formData: FormData,
): Promise<ApplicationActionResult> {
  try {
    const userId = await requireAdminId();
    const company = String(formData.get("company") ?? "").trim();
    if (!company) return { ok: false, error: "Company is required." };

    const app = await createApplication({
      userId,
      company,
      role: String(formData.get("role") ?? "").trim() || undefined,
      status: parseStatus(formData.get("status")),
      source: parseSource(formData.get("source")),
      referrerName: String(formData.get("referrerName") ?? "").trim() || undefined,
      referrerContact: String(formData.get("referrerContact") ?? "").trim() || undefined,
      appliedAt: String(formData.get("appliedAt") ?? "").trim() || undefined,
      notes: String(formData.get("notes") ?? "").trim() || undefined,
      jobLink: String(formData.get("jobLink") ?? "").trim() || undefined,
    });

    revalidatePath("/admin/tracker");
    return { ok: true, id: app.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create.";
    return { ok: false, error: message };
  }
}

export async function updateApplicationAction(
  id: string,
  patch: {
    company?: string;
    role?: string;
    status?: ApplicationStatus;
    source?: ApplicationSource;
    referrerName?: string;
    referrerContact?: string;
    appliedAt?: string;
    notes?: string;
    jobLink?: string;
    statusNote?: string;
  },
): Promise<ApplicationActionResult> {
  try {
    const userId = await requireAdminId();
    if (!id) return { ok: false, error: "id required" };
    const updated = await updateApplication(userId, id, patch);
    if (!updated) return { ok: false, error: "Not found" };
    revalidatePath("/admin/tracker");
    return { ok: true, id: updated.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update.";
    return { ok: false, error: message };
  }
}

export async function updateApplicationStatusAction(
  id: string,
  status: ApplicationStatus,
): Promise<ApplicationActionResult> {
  return updateApplicationAction(id, { status });
}

export async function deleteApplicationAction(id: string): Promise<ApplicationActionResult> {
  try {
    const userId = await requireAdminId();
    if (!id) return { ok: false, error: "id required" };
    const removed = await deleteApplication(userId, id);
    if (!removed) return { ok: false, error: "Not found" };
    revalidatePath("/admin/tracker");
    return { ok: true, id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete.";
    return { ok: false, error: message };
  }
}
