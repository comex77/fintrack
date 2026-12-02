import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { apiKeys, users } from "@/db/schema";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function generateRawApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const secretPart = crypto.randomBytes(20).toString("hex");
  const rawKey = `ft_live_${secretPart}`;
  const keyPrefix = rawKey.slice(0, 14);
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

export async function createUserApiKey(userId: string, label: string) {
  await ensureDbReady();
  const { rawKey, keyPrefix, keyHash } = generateRawApiKey();
  const id = crypto.randomUUID();
  const now = Date.now();

  await db.insert(apiKeys).values({
    id,
    userId,
    label: label.trim() || "iPhone Apple Pay",
    keyPrefix,
    keyHash,
    lastUsedAt: null,
    createdAt: now,
  });

  return {
    id,
    label: label.trim() || "iPhone Apple Pay",
    keyPrefix,
    rawKey,
    createdAt: now,
  };
}

export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }

  const xApiKey = request.headers.get("x-api-key")?.trim();
  if (xApiKey) {
    return xApiKey;
  }

  const url = new URL(request.url);
  const queryToken = url.searchParams.get("token")?.trim();
  if (queryToken) {
    return queryToken;
  }

  return null;
}

export async function authenticateApiKey(request: Request): Promise<{
  apiKeyId: string;
  user: { id: string; name: string; email: string; role: "owner" | "member" };
} | null> {
  await ensureDbReady();
  const rawKey = extractBearerToken(request);
  if (!rawKey) return null;

  const keyHash = hashApiKey(rawKey);

  const rows = await db
    .select({
      apiKeyId: apiKeys.id,
      userId: users.id,
      userName: users.name,
      userEmail: users.email,
      userRole: users.role,
    })
    .from(apiKeys)
    .innerJoin(users, eq(apiKeys.userId, users.id))
    .where(eq(apiKeys.keyHash, keyHash))
    .limit(1);

  const match = rows[0];
  if (!match) return null;

  await db
    .update(apiKeys)
    .set({ lastUsedAt: Date.now() })
    .where(eq(apiKeys.id, match.apiKeyId));

  return {
    apiKeyId: match.apiKeyId,
    user: {
      id: match.userId,
      name: match.userName,
      email: match.userEmail,
      role: match.userRole,
    },
  };
}
