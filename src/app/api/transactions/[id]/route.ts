import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { categories, transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { parseMyrAmountToSen } from "@/lib/money";
import { parseTransactedAt } from "@/lib/parsers";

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

  const existingRows = await db
    .select()
    .from(transactions)
    .where(eq(transactions.id, id))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    return NextResponse.json(
      { error: "Transaction not found." },
      { status: 404 }
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const updates: Partial<typeof transactions.$inferInsert> = {
    updatedAt: Date.now(),
  };

  if (payload.amount !== undefined) {
    const amountSen = parseMyrAmountToSen(payload.amount);
    if (amountSen === null) {
      return NextResponse.json(
        { error: "Enter a valid MYR amount greater than RM 0.00." },
        { status: 400 }
      );
    }
    updates.amountSen = amountSen;
  }

  if (payload.merchant !== undefined) {
    const merchant =
      typeof payload.merchant === "string"
        ? payload.merchant.trim().slice(0, 120)
        : "";
    if (!merchant) {
      return NextResponse.json(
        { error: "Merchant cannot be empty." },
        { status: 400 }
      );
    }
    updates.merchant = merchant;
  }

  if (payload.categoryId !== undefined) {
    if (
      payload.categoryId === null ||
      payload.categoryId === "" ||
      payload.categoryId === "uncategorized"
    ) {
      updates.categoryId = null;
    } else if (typeof payload.categoryId === "string") {
      const cat = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.id, payload.categoryId))
        .limit(1);
      updates.categoryId = cat[0]?.id ?? null;
    }
  }

  if (payload.cardName !== undefined) {
    updates.cardName =
      typeof payload.cardName === "string" && payload.cardName.trim()
        ? payload.cardName.trim().slice(0, 80)
        : null;
  }

  if (payload.note !== undefined) {
    updates.note =
      typeof payload.note === "string" && payload.note.trim()
        ? payload.note.trim().slice(0, 300)
        : null;
  }

  if (payload.source === "apple_pay" || payload.source === "manual") {
    updates.source = payload.source;
  }

  if (payload.transactedAt !== undefined) {
    updates.transactedAt = parseTransactedAt(
      payload.transactedAt,
      existing.transactedAt
    );
  }

  await db.update(transactions).set(updates).where(eq(transactions.id, id));

  const updatedRows = await db
    .select()
    .from(transactions)
    .where(eq(transactions.id, id))
    .limit(1);

  return NextResponse.json({ transaction: updatedRows[0] });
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

  const existing = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.id, id))
    .limit(1);

  if (!existing[0]) {
    return NextResponse.json(
      { error: "Transaction not found." },
      { status: 404 }
    );
  }

  await db.delete(transactions).where(eq(transactions.id, id));
  return NextResponse.json({ ok: true, id });
}
