import { redirect } from "next/navigation";
import { getCurrentUser, hasAnyUsers, type SessionUser } from "./auth";

export async function requirePageAuth(): Promise<SessionUser> {
  const initialized = await hasAnyUsers();
  if (!initialized) {
    redirect("/setup");
  }

  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return user;
}
