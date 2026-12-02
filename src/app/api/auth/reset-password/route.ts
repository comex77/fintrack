import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import {
  hashPassword,
  setSessionCookie,
  verifyAdminRecoverySecret,
  verifyRecoveryAnswer,
} from "@/lib/auth";

/**
 * GET /api/auth/reset-password?email=...
 * Looks up whether the account has a personal recovery question configured.
 */
export async function GET(request: Request) {
  await ensureDbReady();
  const url = new URL(request.url);
  const email = url.searchParams.get("email")?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json(
      { error: "Enter your email address first." },
      { status: 400 }
    );
  }

  const rows = await db
    .select({
      recoveryQuestion: users.recoveryQuestion,
      recoveryAnswerHash: users.recoveryAnswerHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const user = rows[0];
  if (!user) {
    return NextResponse.json(
      { error: "No account found with that email address." },
      { status: 404 }
    );
  }

  const hasRecoveryQuestion = Boolean(
    user.recoveryQuestion && user.recoveryAnswerHash
  );

  return NextResponse.json({
    hasRecoveryQuestion,
    recoveryQuestion: hasRecoveryQuestion ? user.recoveryQuestion : null,
  });
}

const resetSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  recoveryAnswer: z.string().trim().optional(),
  recoverySecret: z.string().trim().optional(),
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

    const email = parsed.data.email.toLowerCase();
    const existing = await db
      .select()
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

    let authorized = false;

    if (parsed.data.recoveryAnswer) {
      if (!user.recoveryAnswerHash) {
        return NextResponse.json(
          {
            error:
              "This account has no recovery question set yet. Use the Vercel secret option below to reset, then set a recovery question in Settings.",
          },
          { status: 400 }
        );
      }
      authorized = verifyRecoveryAnswer(
        parsed.data.recoveryAnswer,
        user.recoveryAnswerHash
      );
      if (!authorized) {
        return NextResponse.json(
          { error: "Incorrect recovery answer. Please try again." },
          { status: 403 }
        );
      }
    } else if (parsed.data.recoverySecret) {
      authorized = verifyAdminRecoverySecret(parsed.data.recoverySecret);
      if (!authorized) {
        return NextResponse.json(
          {
            error:
              "Invalid Vercel recovery secret. Check SESSION_SECRET in Vercel → Environment Variables.",
          },
          { status: 403 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "Enter your recovery answer to reset your password." },
        { status: 400 }
      );
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword) })
      .where(eq(users.id, user.id));

    await setSessionCookie(user.id);

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Password reset error:", error);
    return NextResponse.json(
      { error: "Unable to reset password right now." },
      { status: 500 }
    );
  }
}
