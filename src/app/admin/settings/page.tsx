import { listConfigKeys } from "@/lib/config-store";
import { SettingsClient, type ConfigKeyRow } from "./settings-client";
import { ChangePasswordCard } from "./change-password-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const keys = (await listConfigKeys()) as ConfigKeyRow[];

  return (
    <main className="mx-auto grid max-w-4xl gap-6 px-5 py-6 sm:px-8">
      <header>
        <h1 className="text-2xl font-semibold text-[#111827]">Settings</h1>
        <p className="mt-1 text-sm text-[#64748b]">
          Manage Groq (grok_api_key), Google OAuth and Gmail sync here. Stored values are encrypted.
          Manage EMBEDDING_FUNCTION_SECRET in both Vercel and Supabase Edge Function Secrets.
          This version no longer uses huggingface_api_key.
        </p>
      </header>
      <SettingsClient initialKeys={keys} />
      <ChangePasswordCard />
    </main>
  );
}
