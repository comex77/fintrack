import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { appSettings } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { createUserApiKey } from "@/lib/api-keys";
import {
  buildAppleShortcutPlist,
  buildShareableTemplateShortcutPlist,
} from "@/lib/apple-shortcut-generator";
import {
  getPublishedShortcutInfo,
  SHORTCUT_ICLOUD_URL_KEY,
  SHORTCUT_SIGNED_B64_KEY,
} from "@/lib/published-shortcut";
import { listCategories } from "@/lib/transactions-service";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const info = await getPublishedShortcutInfo();
  return NextResponse.json(info);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    origin?: string;
    label?: string;
    mode?: "personal" | "template";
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
  const activeCategories = await listCategories(false);

  if (body.mode === "template") {
    const plistXml = buildShareableTemplateShortcutPlist({
      webhookUrl,
      categories: activeCategories.map((c) => c.name),
    });

    return NextResponse.json(
      {
        filename: "FinTrack Apple Pay.unsigned.shortcut",
        plistXml,
        webhookUrl,
        mode: "template",
      },
      { status: 201 }
    );
  }

  const label =
    typeof body.label === "string" && body.label.trim()
      ? body.label.trim().slice(0, 60)
      : "Apple Pay Shortcut";

  const createdKey = await createUserApiKey(user.id, label);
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
      mode: "personal",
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

/**
 * PUT /api/apple-shortcut
 * Publishes an iCloud Shortcuts link and/or a Mac-signed `.shortcut` file
 * inside FinTrack so any household member can install it in 1 tap on iPhone.
 */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "owner") {
    return NextResponse.json(
      { error: "Only the household owner can publish the shared shortcut." },
      { status: 403 }
    );
  }

  await ensureDbReady();
  const body = (await request.json().catch(() => null)) as {
    icloudUrl?: string | null;
    signedShortcutBase64?: string | null;
  } | null;

  if (!body) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const now = Date.now();

  if (body.icloudUrl !== undefined) {
    const trimmed = (body.icloudUrl ?? "").trim();
    if (!trimmed) {
      await db
        .delete(appSettings)
        .where(eq(appSettings.key, SHORTCUT_ICLOUD_URL_KEY));
    } else {
      if (!/^https:\/\/(www\.)?icloud\.com\/shortcuts\/[a-zA-Z0-9_-]+/i.test(trimmed)) {
        return NextResponse.json(
          {
            error:
              "Enter a valid Apple iCloud Shortcuts link (https://www.icloud.com/shortcuts/...).",
          },
          { status: 400 }
        );
      }
      await db
        .insert(appSettings)
        .values({
          key: SHORTCUT_ICLOUD_URL_KEY,
          value: trimmed,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: trimmed, updatedAt: now },
        });
    }
  }

  if (body.signedShortcutBase64 !== undefined) {
    const b64 = (body.signedShortcutBase64 ?? "").trim();
    if (!b64) {
      await db
        .delete(appSettings)
        .where(eq(appSettings.key, SHORTCUT_SIGNED_B64_KEY));
    } else {
      // Signed Apple Shortcuts files are typically ~20KB–60KB; cap at 512KB
      if (b64.length > 700_000) {
        return NextResponse.json(
          { error: "Shortcut file is too large (max 512 KB)." },
          { status: 400 }
        );
      }
      const buf = Buffer.from(b64, "base64");
      // Apple signed .shortcut files start with AEA1 header (Apple Encrypted Archive)
      const header = buf.subarray(0, 4).toString("ascii");
      if (header !== "AEA1") {
        return NextResponse.json(
          {
            error:
              "This file is not a signed Apple Shortcut. Run the Mac `shortcuts sign` command first and upload `FinTrack Apple Pay.shortcut` (not `.unsigned.shortcut`).",
          },
          { status: 400 }
        );
      }
      await db
        .insert(appSettings)
        .values({
          key: SHORTCUT_SIGNED_B64_KEY,
          value: b64,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: b64, updatedAt: now },
        });
    }
  }

  const info = await getPublishedShortcutInfo();
  return NextResponse.json({ ok: true, ...info });
}
