import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hashPassword, verifyPassword } from "@/lib/password";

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

export type UserRole = "user" | "admin";

export type AppUser = {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
};

type UserRow = AppUser & { password_hash: string };

export async function findUserByEmail(email: string): Promise<AppUser | null> {
  const { data, error } = await getClient()
    .from("users")
    .select("id, email, name, role")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return (data as AppUser | null) ?? null;
}

export async function authenticateUser(
  email: string,
  password: string,
): Promise<AppUser | null> {
  const { data, error } = await getClient()
    .from("users")
    .select("id, email, name, role, password_hash")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as UserRow;
  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role };
}

export async function createUser(input: {
  email: string;
  password: string;
  name?: string;
  role?: UserRole;
}): Promise<AppUser> {
  const password_hash = await hashPassword(input.password);
  const { data, error } = await getClient()
    .from("users")
    .insert({
      email: input.email.toLowerCase(),
      password_hash,
      name: input.name ?? null,
      role: input.role ?? "user",
    })
    .select("id, email, name, role")
    .single();
  if (error) throw error;
  return data as AppUser;
}

export async function updatePassword(
  userId: string,
  currentPlaintext: string,
  newPlaintext: string,
): Promise<{ ok: true } | { ok: false; reason: "not_found" | "wrong_password" | "weak_password" }> {
  if (newPlaintext.length < 8) return { ok: false, reason: "weak_password" };

  const { data, error } = await getClient()
    .from("users")
    .select("id, password_hash")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ok: false, reason: "not_found" };

  const ok = await verifyPassword(currentPlaintext, (data as { password_hash: string }).password_hash);
  if (!ok) return { ok: false, reason: "wrong_password" };

  const newHash = await hashPassword(newPlaintext);
  const { error: updateError } = await getClient()
    .from("users")
    .update({ password_hash: newHash })
    .eq("id", userId);
  if (updateError) throw updateError;

  return { ok: true };
}

export async function countUsers(): Promise<number> {
  const { count, error } = await getClient()
    .from("users")
    .select("*", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}
