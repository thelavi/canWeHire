import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn, auth } from "@/auth";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ next?: string; error?: string }>;

async function loginAction(formData: FormData): Promise<void> {
  "use server";
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/admin");

  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: next,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(`/login?error=${encodeURIComponent(error.type)}&next=${encodeURIComponent(next)}`);
    }
    throw error;
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const session = await auth();
  const params = await searchParams;
  const next = params.next ?? "/admin";

  if (session?.user) {
    redirect(next);
  }

  return (
    <main style={{ maxWidth: 360, margin: "10vh auto", padding: 24, fontFamily: "system-ui" }}>
      <h1 style={{ marginBottom: 16 }}>Sign in</h1>
      <form action={loginAction} style={{ display: "grid", gap: 12 }}>
        <input type="hidden" name="next" value={next} />
        <label style={{ display: "grid", gap: 4 }}>
          <span>Email</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            style={inputStyle}
          />
        </label>
        <label style={{ display: "grid", gap: 4 }}>
          <span>Password</span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            style={inputStyle}
          />
        </label>
        {params.error ? (
          <p style={{ color: "#c0392b", margin: 0 }}>
            Invalid email or password.
          </p>
        ) : null}
        <button type="submit" style={buttonStyle}>
          Sign in
        </button>
      </form>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  padding: "8px 10px",
  border: "1px solid #ccc",
  borderRadius: 4,
  fontSize: 14,
};

const buttonStyle: React.CSSProperties = {
  padding: "10px 12px",
  border: 0,
  borderRadius: 4,
  background: "#111",
  color: "#fff",
  fontSize: 14,
  cursor: "pointer",
};
