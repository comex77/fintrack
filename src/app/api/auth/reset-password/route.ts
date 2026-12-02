import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import {
  hashPassword,
  setSessionCookie,
  verifyAdminRecoverySecret,
} from "@/lib/auth";

const resetSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  recoverySecret: z.string().trim().min(1, "Recovery secret is required"),
  newPassword: z
    .string()
    .min(6, "New password must be at least 6 characters")
    .max(128),
});

export async function POST(request: Request) {
  try {
    await ensureDbReady();
    const body = await request.json().catch(() => null);
    const parsed = resetSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    if (!verifyAdminRecoverySecret(parsed.data.recoverySecret)) {
      return NextResponse.json(
        {
          error:
            "Invalid recovery secret. Copy your SESSION_SECRET value from Vercel → Settings → Environment Variables.",
        },
        { status: 403 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const user = existing[0];
    if (!user) {
      return NextResponse.json(
        { error: "No account found with that email address." },
        { status: 404 }
      );
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword) })
      .where(eq(users.id, user.id));

    await setSessionCookie(user.id);

    return NextResponse.json({ ok: true, user });
  } catch (error) {
    console.error("Password reset error:", error);
    return NextResponse.json(
      { error: "Unable to reset password right now." },
      { status: 500 }
    );
  }
}
