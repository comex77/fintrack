import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { categories, transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { parseMyrAmountToSen } from "@/lib/money";
import { parseTransactedAt } from "@/lib/parsers";
import {
  ingestApplePayTransaction,
  queryTransactionsAndSummary,
} from "@/lib/transactions-service";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const periodParam = url.searchParams.get("period") || "month";
  const period =
    periodParam === "today" ||
    periodParam === "week" ||
    periodParam === "month" ||
    periodParam === "all"
      ? periodParam
      : "month";

  const sourceParam = url.searchParams.get("source") || "all";
  const source =
    sourceParam === "apple_pay" || sourceParam === "manual"
      ? sourceParam
      : "all";

  const categoryId = url.searchParams.get("categoryId") || undefined;
  const userScope = url.searchParams.get("userId") || "all";
  const q = url.searchParams.get("q") || undefined;

  const data = await queryTransactionsAndSummary({
    period,
    source,
    categoryId,
    userId: userScope === "me" ? user.id : userScope,
    q,
  });

  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDbReady();
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;

  // Support Apple Pay Simulator directly from the authenticated setup screen
  if (payload.source === "apple_pay" && payload.simulate === true) {
    const simulated = await ingestApplePayTransaction({
      userId: user.id,
      amount: payload.amount,
      merchant: payload.merchant,
      card: payload.card ?? payload.cardName,
      category: payload.category,
      note: payload.note,
      transactedAt: payload.transactedAt,
    });
    if (!simulated.ok) {
      return NextResponse.json(
        { error: simulated.error },
        { status: simulated.status }
      );
    }
    return NextResponse.json(simulated, { status: 201 });
  }

  const amountSen = parseMyrAmountToSen(payload.amount);
  if (amountSen === null) {
    return NextResponse.json(
      { error: "Enter a valid MYR amount greater than RM 0.00." },
      { status: 400 }
    );
  }

  const merchant =
    typeof payload.merchant === "string" && payload.merchant.trim().length > 0
      ? payload.merchant.trim().slice(0, 120)
      : "";
  if (!merchant) {
    return NextResponse.json(
      { error: "Merchant or description is required." },
      { status: 400 }
    );
  }

  let categoryId: string | null = null;
  if (
    typeof payload.categoryId === "string" &&
    payload.categoryId.trim() !== "" &&
    payload.categoryId !== "uncategorized"
  ) {
    const found = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, payload.categoryId))
      .limit(1);
    categoryId = found[0]?.id ?? null;
  }

  const cardName =
    typeof payload.cardName === "string" && payload.cardName.trim()
      ? payload.cardName.trim().slice(0, 80)
      : null;

  const note =
    typeof payload.note === "string" && payload.note.trim()
      ? payload.note.trim().slice(0, 300)
      : null;

  const source = payload.source === "apple_pay" ? "apple_pay" : "manual";
  const transactedAt = parseTransactedAt(payload.transactedAt);
  const now = Date.now();
  const id = crypto.randomUUID();

  await db.insert(transactions).values({
    id,
    userId: user.id,
    categoryId,
    amountSen,
    currency: "MYR",
    merchant,
    cardName,
    note,
    source,
    transactedAt,
    createdAt: now,
    updatedAt: now,
  });

  return NextResponse.json(
    {
      transaction: {
        id,
        userId: user.id,
        categoryId,
        amountSen,
        currency: "MYR",
        merchant,
        cardName,
        note,
        source,
        transactedAt,
        createdAt: now,
        updatedAt: now,
      },
    },
    { status: 201 }
  );
}
