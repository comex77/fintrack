import { eq, inArray } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { appSettings } from "@/db/schema";

export const SHORTCUT_ICLOUD_URL_KEY = "apple_shortcut_icloud_url";
export const SHORTCUT_SIGNED_B64_KEY = "apple_shortcut_signed_b64";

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
