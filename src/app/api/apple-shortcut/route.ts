import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createUserApiKey } from "@/lib/api-keys";
import { buildAppleShortcutPlist } from "@/lib/apple-shortcut-generator";
import { listCategories } from "@/lib/transactions-service";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    origin?: string;
    label?: string;
  };

  const reqUrl = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") || "https";
  const detectedOrigin = forwardedHost
    ? `${forwardedProto}://${forwardedHost}`
    : reqUrl.origin;

  const baseOrigin =
    typeof body.origin === "string" && /^https?:\/\/.+/.test(body.origin.trim())
      ? body.origin.trim().replace(/\/+$/, "")
      : detectedOrigin;

  const webhookUrl = `${baseOrigin}/api/v1/transactions/apple-pay`;
  const label =
    typeof body.label === "string" && body.label.trim()
      ? body.label.trim().slice(0, 60)
      : "Apple Pay Shortcut";

  const [createdKey, activeCategories] = await Promise.all([
    createUserApiKey(user.id, label),
    listCategories(false),
  ]);

  const plistXml = buildAppleShortcutPlist({
    webhookUrl,
    apiKey: createdKey.rawKey,
    categories: activeCategories.map((c) => c.name),
  });

  return NextResponse.json(
    {
      filename: "FinTrack Apple Pay.unsigned.shortcut",
      plistXml,
      webhookUrl,
      apiKey: {
        id: createdKey.id,
        label: createdKey.label,
        keyPrefix: createdKey.keyPrefix,
        rawKey: createdKey.rawKey,
        createdAt: createdKey.createdAt,
      },
    },
    { status: 201 }
  );
}
