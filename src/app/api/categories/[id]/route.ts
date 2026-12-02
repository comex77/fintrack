import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { categories } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(48).optional(),
  icon: z.string().trim().min(1).max(32).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  isArchived: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDbReady();
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateCategorySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid category update" },
      { status: 400 }
    );
  }

  const updates: Partial<typeof categories.$inferInsert> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.icon !== undefined) updates.icon = parsed.data.icon;
  if (parsed.data.color !== undefined) updates.color = parsed.data.color;
  if (parsed.data.isArchived !== undefined) {
    updates.isArchived = parsed.data.isArchived ? 1 : 0;
  }
  if (parsed.data.sortOrder !== undefined) {
    updates.sortOrder = parsed.data.sortOrder;
  }

  try {
    await db.update(categories).set(updates).where(eq(categories.id, id));
  } catch {
    return NextResponse.json(
      { error: "A category with that name already exists." },
      { status: 409 }
    );
  }

  const rows = await db
    .select()
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);

  if (!rows[0]) {
    return NextResponse.json({ error: "Category not found" }, { status: 404 });
  }

  return NextResponse.json({ category: rows[0] });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDbReady();
  const { id } = await context.params;
  await db.delete(categories).where(eq(categories.id, id));
  return NextResponse.json({ ok: true, id });
}
