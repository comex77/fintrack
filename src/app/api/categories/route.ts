import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { categories } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { listCategories } from "@/lib/transactions-service";

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(48),
  icon: z.string().trim().min(1).max(32).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color")
    .optional(),
});

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const includeArchived = url.searchParams.get("includeArchived") === "true";
  const items = await listCategories(includeArchived);
  return NextResponse.json({ categories: items });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDbReady();
  const body = await request.json().catch(() => null);
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid category" },
      { status: 400 }
    );
  }

  const maxOrderRow = await db
    .select({ maxOrder: sql<number>`COALESCE(MAX(${categories.sortOrder}), 0)` })
    .from(categories);
  const nextOrder = Number(maxOrderRow[0]?.maxOrder ?? 0) + 1;

  const id = crypto.randomUUID();
  const now = Date.now();

  try {
    await db.insert(categories).values({
      id,
      name: parsed.data.name,
      icon: parsed.data.icon || "tag",
      color: parsed.data.color || "#0D5C48",
      sortOrder: nextOrder,
      isArchived: 0,
      createdAt: now,
    });
  } catch {
    return NextResponse.json(
      { error: "A category with this name already exists." },
      { status: 409 }
    );
  }

  return NextResponse.json(
    {
      category: {
        id,
        name: parsed.data.name,
        icon: parsed.data.icon || "tag",
        color: parsed.data.color || "#0D5C48",
        sortOrder: nextOrder,
        isArchived: 0,
        createdAt: now,
      },
    },
    { status: 201 }
  );
}
