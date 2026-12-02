import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/api-keys";
import { parseRawApplePayInput } from "@/lib/apple-shortcut-generator";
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
 * Accepts structured JSON ({ amount, merchant, card, category, note })
 * OR compact Shortcut input ({ raw: "RM 18.50\nZus Coffee\nMaybank Visa", category }).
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

  const rawParsed = parseRawApplePayInput(payload.raw);

  const result = await ingestApplePayTransaction({
    userId: auth.user.id,
    amount: payload.amount ?? rawParsed.amount,
    merchant: payload.merchant ?? payload.name ?? rawParsed.merchant,
    card:
      payload.card ??
      payload.cardName ??
      payload.card_name ??
      payload.cardOrPass ??
      rawParsed.card,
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
