import { eq, inArray } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { appSettings } from "@/db/schema";

export const SHORTCUT_ICLOUD_URL_KEY = "apple_shortcut_icloud_url";
export const SHORTCUT_SIGNED_B64_KEY = "apple_shortcut_signed_b64";
export const LAST_WEBHOOK_LOG_PREFIX = "last_apple_pay_webhook:";

export interface LastWebhookLog {
  timestamp: number;
  status: number;
  ok: boolean;
  receivedPreview: string;
  message: string;
}

export async function saveLastWebhookLog(
  userId: string,
  entry: LastWebhookLog
): Promise<void> {
  await ensureDbReady();
  const key = `${LAST_WEBHOOK_LOG_PREFIX}${userId}`;
  const value = JSON.stringify(entry);
  await db
    .insert(appSettings)
    .values({ key, value, updatedAt: entry.timestamp })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value, updatedAt: entry.timestamp },
    });
}

export async function getLastWebhookLog(
  userId: string
): Promise<LastWebhookLog | null> {
  await ensureDbReady();
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, `${LAST_WEBHOOK_LOG_PREFIX}${userId}`))
    .limit(1);

  if (!rows[0]?.value) return null;
  try {
    return JSON.parse(rows[0].value) as LastWebhookLog;
  } catch {
    return null;
  }
}

export interface PublishedShortcutInfo {
  icloudUrl: string | null;
  hasSignedFile: boolean;
  updatedAt: number | null;
}

export async function getPublishedShortcutInfo(): Promise<PublishedShortcutInfo> {
  await ensureDbReady();
  const rows = await db
    .select()
    .from(appSettings)
    .where(
      inArray(appSettings.key, [SHORTCUT_ICLOUD_URL_KEY, SHORTCUT_SIGNED_B64_KEY])
    );

  const icloudRow = rows.find((r) => r.key === SHORTCUT_ICLOUD_URL_KEY);
  const fileRow = rows.find((r) => r.key === SHORTCUT_SIGNED_B64_KEY);

  return {
    icloudUrl: icloudRow?.value || null,
    hasSignedFile: Boolean(fileRow?.value),
    updatedAt:
      Math.max(icloudRow?.updatedAt ?? 0, fileRow?.updatedAt ?? 0) || null,
  };
}

export async function getSignedShortcutBuffer(): Promise<Buffer | null> {
  await ensureDbReady();
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, SHORTCUT_SIGNED_B64_KEY))
    .limit(1);

  const b64 = rows[0]?.value;
  if (!b64) return null;
  return Buffer.from(b64, "base64");
}
