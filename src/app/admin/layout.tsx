import Link from "next/link";
import { auth, signOut } from "@/auth";

export const runtime = "nodejs";

async function signOutAction(): Promise<void> {
  "use server";
  await signOut({ redirectTo: "/login" });
}

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <div className="min-h-screen bg-[#f7f8fb] text-[#18202f]">
      <header className="border-b border-[#dfe4ec] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#64748b]">
              CanWeHire / Admin
            </p>
            <nav className="flex items-center gap-1 text-sm">
              <Link
                href="/admin"
                className="rounded-md px-2.5 py-1.5 font-medium text-[#475569] hover:bg-[#f1f5f9]"
              >
                Chunks
              </Link>
              <Link
                href="/admin/tracker"
                className="rounded-md px-2.5 py-1.5 font-medium text-[#475569] hover:bg-[#f1f5f9]"
              >
                Tracker
              </Link>
              <Link
                href="/admin/settings"
                className="rounded-md px-2.5 py-1.5 font-medium text-[#475569] hover:bg-[#f1f5f9]"
              >
                Settings
              </Link>
            </nav>
          </div>
          {session?.user ? (
            <div className="flex items-center gap-3 text-xs text-[#64748b]">
              <span>
                {session.user.email}
                <span className="ml-1 rounded bg-[#e0e7ff] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#3730a3]">
                  {session.user.role}
                </span>
              </span>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="rounded-md border border-[#d8dee8] bg-white px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#f1f5f9]"
                >
                  Sign out
                </button>
              </form>
            </div>
          ) : null}
        </div>
      </header>
      {children}
    </div>
  );
}
