import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import {
  getCurrentUser,
  hashRecoveryAnswer,
  verifyPassword,
} from "@/lib/auth";

const updateRecoverySchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  recoveryQuestion: z
    .string()
    .trim()
    .min(3, "Recovery question is required")
    .max(140),
  recoveryAnswer: z
    .string()
    .trim()
    .min(2, "Recovery answer must be at least 2 characters")
    .max(120),
});

export async function POST(request: Request) {
  const sessionUser = await getCurrentUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDbReady();
  const body = await request.json().catch(() => null);
  const parsed = updateRecoverySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input" },
      { status: 400 }
    );
  }

  const rows = await db
    .select()
    .from(users)
    .where(eq(users.id, sessionUser.id))
    .limit(1);

  const dbUser = rows[0];
  if (
    !dbUser ||
    !verifyPassword(parsed.data.currentPassword, dbUser.passwordHash)
  ) {
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 400 }
    );
  }

  await db
    .update(users)
    .set({
      recoveryQuestion: parsed.data.recoveryQuestion,
      recoveryAnswerHash: hashRecoveryAnswer(parsed.data.recoveryAnswer),
    })
    .where(eq(users.id, sessionUser.id));

  return NextResponse.json({
    ok: true,
    recoveryQuestion: parsed.data.recoveryQuestion,
  });
}
