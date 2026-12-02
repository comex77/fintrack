import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { transactions, users } from "@/db/schema";
import { getCurrentUser, hashPassword } from "@/lib/auth";

const addMemberSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().email("Enter a valid email address").max(120),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDbReady();
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      createdAt: users.createdAt,
      transactionCount: sql<number>`COUNT(${transactions.id})`,
    })
    .from(users)
    .leftJoin(transactions, eq(users.id, transactions.userId))
    .groupBy(users.id)
    .orderBy(asc(users.createdAt));

  return NextResponse.json({
    members: rows.map((r) => ({
      ...r,
      transactionCount: Number(r.transactionCount ?? 0),
    })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (user.role !== "owner") {
    return NextResponse.json(
      { error: "Only the household owner can add members." },
      { status: 403 }
    );
  }

  await ensureDbReady();
  const body = await request.json().catch(() => null);
  const parsed = addMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid member details" },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing[0]) {
    return NextResponse.json(
      { error: "An account with that email already exists." },
      { status: 409 }
    );
  }

  const id = crypto.randomUUID();
  const now = Date.now();

  await db.insert(users).values({
    id,
    name: parsed.data.name,
    email,
    passwordHash: hashPassword(parsed.data.password),
    role: "member",
    createdAt: now,
  });

  return NextResponse.json(
    {
      member: {
        id,
        name: parsed.data.name,
        email,
        role: "member",
        createdAt: now,
        transactionCount: 0,
      },
    },
    { status: 201 }
  );
}
