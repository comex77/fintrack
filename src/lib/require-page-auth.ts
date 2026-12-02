import { redirect } from "next/navigation";
import { getCurrentUser, type SessionUser } from "./auth";

export async function requirePageAuth(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return user;
}
