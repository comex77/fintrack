import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/api-keys";
import { parseRawApplePayInput } from "@/lib/apple-shortcut-generator";
import { formatMyr } from "@/lib/money";
import { saveLastWebhookLog } from "@/lib/published-shortcut";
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
        notification:
          "FinTrack error: Invalid API key. Update your key in the FinTrack Apple Pay shortcut.",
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
        notification:
          "FinTrack error: Invalid API key. Update your key in the FinTrack Apple Pay shortcut.",
      },
      { status: 401 }
    );
  }

  let payload: Record<string, unknown> = {};
  const contentType = request.headers.get("content-type") || "";
  const now = Date.now();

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
        try {
          payload = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          // Accept plain text body directly as raw Shortcut Input
          payload = { raw: rawText };
        }
      }
    }
  } catch {
    const errMsg =
      "Could not parse request body. Send JSON with { amount, merchant, category, card }.";
    await saveLastWebhookLog(auth.user.id, {
      timestamp: now,
      status: 400,
      ok: false,
      receivedPreview: "(unparseable request body)",
      message: errMsg,
    }).catch(() => {});

    return NextResponse.json(
      {
        ok: false,
        error: errMsg,
        notification: `FinTrack error: ${errMsg}`,
      },
      { status: 400 }
    );
  }

  const receivedPreview = JSON.stringify(payload).slice(0, 260);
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
    await saveLastWebhookLog(auth.user.id, {
      timestamp: now,
      status: result.status,
      ok: false,
      receivedPreview,
      message: result.error,
    }).catch(() => {});

    return NextResponse.json(
      {
        ok: false,
        error: result.error,
        notification: `FinTrack error: ${result.error}`,
      },
      { status: result.status }
    );
  }

  await saveLastWebhookLog(auth.user.id, {
    timestamp: now,
    status: 201,
    ok: true,
    receivedPreview,
    message: result.notification,
  }).catch(() => {});

  return NextResponse.json(result, { status: 201 });
}
