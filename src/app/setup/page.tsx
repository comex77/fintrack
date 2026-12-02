import { redirect } from "next/navigation";
import { hasAnyUsers } from "@/lib/auth";
import { SetupForm } from "@/components/SetupForm";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await hasAnyUsers()) {
    redirect("/login");
  }

  return (
    <main className="auth-shell">
      <SetupForm />
    </main>
  );
}
