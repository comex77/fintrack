import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import {
  hasAnyUsers,
  hashPassword,
  setSessionCookie,
} from "@/lib/auth";
import { createUserApiKey } from "@/lib/api-keys";

const setupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().email("Enter a valid email address").max(120),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
});

export async function POST(request: Request) {
  try {
    await ensureDbReady();

    if (await hasAnyUsers()) {
      return NextResponse.json(
        { error: "Account setup is already complete. Please sign in instead." },
        { status: 409 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    const email = parsed.data.email.toLowerCase();

    await db.insert(users).values({
      id,
      name: parsed.data.name,
      email,
      passwordHash: hashPassword(parsed.data.password),
      role: "owner",
      createdAt: now,
    });

    await setSessionCookie(id);

    // Pre-generate the user's first Apple Pay Shortcut API key so setup is effortless
    const initialApiKey = await createUserApiKey(id, "My iPhone Apple Pay");

    return NextResponse.json(
      {
        user: {
          id,
          name: parsed.data.name,
          email,
          role: "owner",
        },
        initialApiKey,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Setup error:", error);
    return NextResponse.json(
      { error: "Unable to complete setup." },
      { status: 500 }
    );
  }
}
