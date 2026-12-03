import { desc, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { apiKeys } from "@/db/schema";
import { requirePageAuth } from "@/lib/require-page-auth";
import {
  getLastWebhookLog,
  getPublishedShortcutInfo,
} from "@/lib/published-shortcut";
import { listCategories } from "@/lib/transactions-service";
import { ApplePaySetupClient } from "@/components/ApplePaySetupClient";

export const dynamic = "force-dynamic";

export default async function SetupApplePayPage() {
  const user = await requirePageAuth();
  await ensureDbReady();

  const [keys, categories, publishedShortcut, lastWebhook] = await Promise.all([
    db
      .select({
        id: apiKeys.id,
        label: apiKeys.label,
        keyPrefix: apiKeys.keyPrefix,
        lastUsedAt: apiKeys.lastUsedAt,
        createdAt: apiKeys.createdAt,
      })
      .from(apiKeys)
      .where(eq(apiKeys.userId, user.id))
      .orderBy(desc(apiKeys.createdAt)),
    listCategories(false),
    getPublishedShortcutInfo(),
    getLastWebhookLog(user.id),
  ]);

  return (
    <ApplePaySetupClient
      user={user}
      initialKeys={keys}
      categories={categories}
      initialPublished={publishedShortcut}
      lastWebhook={lastWebhook}
    />
  );
}
