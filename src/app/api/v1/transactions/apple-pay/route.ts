import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/api-keys";
import { formatMyr } from "@/lib/money";
import {
  getUserTodayTotalSen,
  ingestApplePayTransaction,
  listCategories,
} from "@/lib/transactions-service";

/**
 * GET /api/v1/transactions/apple-pay
 * Optional helper for Apple Shortcuts: returns active category names and
 * today's MYR spending total when authenticated with a Bearer API key.
 */
export async function GET(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Unauthorized. Include header 'Authorization: Bearer <YOUR_API_KEY>'.",
      },
      { status: 401 }
    );
  }

  const [activeCategories, todayTotalSen] = await Promise.all([
    listCategories(false),
    getUserTodayTotalSen(auth.user.id),
  ]);

  return NextResponse.json({
    ok: true,
    user: auth.user.name,
    currency: "MYR",
    categories: activeCategories.map((c) => c.name),
    todayTotalSen,
    todayTotalFormatted: formatMyr(todayTotalSen),
  });
}

/**
 * POST /api/v1/transactions/apple-pay
 * Primary webhook called by an iPhone Apple Pay Transaction Shortcut.
 *
 * Accepts JSON (or form data) with:
 * - amount: required (number or string like "18.50" or "RM 18.50")
 * - merchant | name: optional merchant name from iOS Wallet Transaction
 * - category: optional chosen category ("Grocery", "Food", "Personal Spending", "Others")
 * - card | cardName | cardOrPass: optional Apple Pay card name
 * - note: optional note
 * - transactedAt | date: optional timestamp
 */
export async function POST(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Unauthorized. Include header 'Authorization: Bearer <YOUR_API_KEY>'.",
      },
      { status: 401 }
    );
  }

  let payload: Record<string, unknown> = {};
  const contentType = request.headers.get("content-type") || "";

  try {
    if (contentType.includes("application/json")) {
      const json = await request.json();
      if (json && typeof json === "object") {
        payload = json as Record<string, unknown>;
      }
    } else if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = await request.formData();
      for (const [k, v] of form.entries()) {
        payload[k] = typeof v === "string" ? v : v.name;
      }
    } else {
      const rawText = await request.text();
      if (rawText.trim()) {
        payload = JSON.parse(rawText) as Record<string, unknown>;
      }
    }
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Could not parse request body. Send JSON with { amount, merchant, category, card }.",
      },
      { status: 400 }
    );
  }

  const result = await ingestApplePayTransaction({
    userId: auth.user.id,
    amount: payload.amount,
    merchant: payload.merchant ?? payload.name,
    card: payload.card ?? payload.cardName ?? payload.card_name ?? payload.cardOrPass,
    category: payload.category,
    note: payload.note,
    transactedAt: payload.transactedAt ?? payload.transacted_at ?? payload.date,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status }
    );
  }

  return NextResponse.json(result, { status: 201 });
}
