import { redirect } from "next/navigation";
import { getDatabaseStatus } from "@/db";
import { getCurrentUser, hasAnyUsers } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await getCurrentUser()) {
    redirect("/");
  }

  const initialized = await hasAnyUsers();
  const { isEphemeralOnVercel } = getDatabaseStatus();

  return (
    <main className="auth-shell">
      <LoginForm
        initialized={initialized}
        initialMode={initialized ? "login" : "setup"}
        isEphemeralOnVercel={isEphemeralOnVercel}
      />
    </main>
  );
}
