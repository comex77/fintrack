import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { count, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";

export const SESSION_COOKIE_NAME = "fintrack_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "owner" | "member";
}

declare global {
  var __fintrackSessionSecret: string | undefined;
}

function getSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }

  if (globalThis.__fintrackSessionSecret) {
    return globalThis.__fintrackSessionSecret;
  }

  // Persist a local dev secret inside ./data so sessions survive dev server restarts
  try {
    const secretFile = path.resolve(process.cwd(), "data/.session_secret");
    fs.mkdirSync(path.dirname(secretFile), { recursive: true });
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, "utf8").trim();
      if (existing.length >= 32) {
        globalThis.__fintrackSessionSecret = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    globalThis.__fintrackSessionSecret = generated;
    return generated;
  } catch {
    const fallback = crypto
      .createHash("sha256")
      .update(process.env.DATABASE_URL || "fintrack-fallback-secret")
      .digest("hex");
    globalThis.__fintrackSessionSecret = fallback;
    return fallback;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;

  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function normalizeRecoveryAnswer(answer: string): string {
  return answer.trim().toLowerCase().replace(/\s+/g, " ");
}

export function hashRecoveryAnswer(answer: string): string {
  return hashPassword(normalizeRecoveryAnswer(answer));
}

export function verifyRecoveryAnswer(
  answer: string,
  storedHash: string
): boolean {
  return verifyPassword(normalizeRecoveryAnswer(answer), storedHash);
}

/**
 * Verifies the deployment's SESSION_SECRET (or optional PASSWORD_RESET_SECRET)
 * as a last-resort backup if a user forgets their recovery answer.
 */
export function verifyAdminRecoverySecret(candidate: string): boolean {
  const configured =
    process.env.PASSWORD_RESET_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim();
  if (!configured || configured.length < 8) {
    return false;
  }

  const expectedHash = crypto.createHash("sha256").update(configured).digest();
  const actualHash = crypto
    .createHash("sha256")
    .update(candidate.trim())
    .digest();
  return crypto.timingSafeEqual(expectedHash, actualHash);
}

interface SessionPayload {
  uid: string;
  exp: number;
}

export function createSessionToken(userId: string): string {
  const payload: SessionPayload = {
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.uid || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string): Promise<void> {
  const token = createSessionToken(userId);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function hasAnyUsers(): Promise<boolean> {
  await ensureDbReady();
  const rows = await db.select({ value: count() }).from(users);
  return Number(rows[0]?.value ?? 0) > 0;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  await ensureDbReady();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, payload.uid))
    .limit(1);

  return rows[0] ?? null;
}
