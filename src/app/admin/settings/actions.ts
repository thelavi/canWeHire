"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import {
  deleteConfig,
  getConfig,
  setConfig,
} from "@/lib/config-store";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") {
    throw new Error("Unauthorized");
  }
}

export type ConfigActionResult =
  | { ok: true; key?: string; value?: string }
  | { ok: false; error: string };

export async function upsertConfigAction(
  _prev: ConfigActionResult | null,
  formData: FormData,
): Promise<ConfigActionResult> {
  try {
    await requireAdmin();
    const key = String(formData.get("key") ?? "").trim();
    const value = String(formData.get("value") ?? "");
    const description = String(formData.get("description") ?? "").trim() || undefined;
    const isSecret = formData.get("isSecret") !== "false";

    if (!key) return { ok: false, error: "Key is required." };
    if (!value) return { ok: false, error: "Value is required." };
    if (!/^[a-z0-9_]+$/.test(key)) {
      return { ok: false, error: "Key must be lowercase letters, digits, underscores." };
    }

    await setConfig(key, value, { description, isSecret });
    revalidatePath("/admin/settings");
    return { ok: true, key };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save.";
    return { ok: false, error: message };
  }
}

export async function deleteConfigAction(key: string): Promise<ConfigActionResult> {
  try {
    await requireAdmin();
    if (!key) return { ok: false, error: "Key required." };
    await deleteConfig(key);
    revalidatePath("/admin/settings");
    return { ok: true, key };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete.";
    return { ok: false, error: message };
  }
}

export async function revealConfigAction(key: string): Promise<ConfigActionResult> {
  try {
    await requireAdmin();
    if (!key) return { ok: false, error: "Key required." };
    const value = await getConfig(key);
    if (value === null) return { ok: false, error: "Not found." };
    return { ok: true, key, value };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to reveal.";
    return { ok: false, error: message };
  }
}
