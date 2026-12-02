import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const DEFAULT_CATEGORIES = [
  {
    name: "Grocery",
    icon: "shopping-basket",
    color: "#15803D",
    sortOrder: 1,
  },
  {
    name: "Food",
    icon: "utensils",
    color: "#C2410C",
    sortOrder: 2,
  },
  {
    name: "Personal Spending",
    icon: "shopping-bag",
    color: "#1D4ED8",
    sortOrder: 3,
  },
  {
    name: "Others",
    icon: "layers",
    color: "#57534E",
    sortOrder: 4,
  },
] as const;

function getConfiguredRemoteUrl(): string | null {
  const candidates = [
    process.env.TURSO_DATABASE_URL,
    process.env.DATABASE_URL,
    process.env.TURSO_DB_URL,
    process.env.LIBSQL_URL,
  ];
  for (const c of candidates) {
    const trimmed = c?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

export function getDatabaseStatus(): {
  storage: "turso" | "local";
  isEphemeralOnVercel: boolean;
} {
  const raw = getConfiguredRemoteUrl();
  const isRemote = Boolean(
    raw && /^(libsql|https?|wss?):\/\//i.test(raw)
  );
  const isVercel = Boolean(process.env.VERCEL);
  return {
    storage: isRemote ? "turso" : "local",
    isEphemeralOnVercel: isVercel && !isRemote,
  };
}

function resolveDatabaseUrl(): string {
  const raw = getConfiguredRemoteUrl();
  if (raw) {
    if (raw.startsWith("file:")) {
      const filePath = raw.slice("file:".length);
      if (filePath && filePath !== ":memory:") {
        const dir = path.dirname(
          path.resolve(/*turbopackIgnore: true*/ process.cwd(), filePath)
        );
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    return raw;
  }

  // On Vercel without Turso connected, /var/task is read-only; fall back to /tmp so the warning page can still render
  const defaultPath = process.env.VERCEL
    ? "/tmp/fintrack.db"
    : path.resolve(process.cwd(), "data/fintrack.db");
  fs.mkdirSync(path.dirname(defaultPath), { recursive: true });
  return `file:${defaultPath}`;
}

function resolveAuthToken(): string | undefined {
  return (
    process.env.TURSO_AUTH_TOKEN?.trim() ||
    process.env.DATABASE_AUTH_TOKEN?.trim() ||
    process.env.TURSO_DB_AUTH_TOKEN?.trim() ||
    process.env.LIBSQL_AUTH_TOKEN?.trim() ||
    undefined
  );
}

declare global {
  var __fintrackLibsqlClient: Client | undefined;
  var __fintrackDbReadyPromise: Promise<void> | undefined;
}

function getClient(): Client {
  if (!globalThis.__fintrackLibsqlClient) {
    globalThis.__fintrackLibsqlClient = createClient({
      url: resolveDatabaseUrl(),
      authToken: resolveAuthToken(),
    });
  }
  return globalThis.__fintrackLibsqlClient;
}

export const client = getClient();
export const db = drizzle(client, { schema });

async function bootstrapDatabase(): Promise<void> {
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        recovery_question TEXT,
        recovery_answer_hash TEXT,
        role TEXT NOT NULL DEFAULT 'owner',
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL UNIQUE,
        icon TEXT NOT NULL DEFAULT 'tag',
        color TEXT NOT NULL DEFAULT '#57534E',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
        amount_sen INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'MYR',
        merchant TEXT NOT NULL,
        card_name TEXT,
        note TEXT,
        source TEXT NOT NULL DEFAULT 'manual',
        transacted_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_transactions_user_date
        ON transactions(user_id, transacted_at)`,
      `CREATE INDEX IF NOT EXISTS idx_transactions_date
        ON transactions(transacted_at)`,
      `CREATE INDEX IF NOT EXISTS idx_transactions_category
        ON transactions(category_id)`,
      `CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        label TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        last_used_at INTEGER,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_api_keys_user
        ON api_keys(user_id)`,
      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    ],
    "write"
  );

  // Safe idempotent migration for existing Turso/SQLite databases
  for (const alterSql of [
    "ALTER TABLE users ADD COLUMN recovery_question TEXT",
    "ALTER TABLE users ADD COLUMN recovery_answer_hash TEXT",
  ]) {
    try {
      await client.execute(alterSql);
    } catch {
      // Column already exists
    }
  }

  const existing = await client.execute("SELECT COUNT(*) as count FROM categories");
  const count = Number(existing.rows[0]?.count ?? 0);

  if (count === 0) {
    const now = Date.now();
    for (const cat of DEFAULT_CATEGORIES) {
      await client.execute({
        sql: `INSERT OR IGNORE INTO categories (id, name, icon, color, sort_order, is_archived, created_at)
              VALUES (?, ?, ?, ?, ?, 0, ?)`,
        args: [
          crypto.randomUUID(),
          cat.name,
          cat.icon,
          cat.color,
          cat.sortOrder,
          now,
        ],
      });
    }
  }
}

export function ensureDbReady(): Promise<void> {
  if (!globalThis.__fintrackDbReadyPromise) {
    globalThis.__fintrackDbReadyPromise = bootstrapDatabase().catch((err) => {
      globalThis.__fintrackDbReadyPromise = undefined;
      throw err;
    });
  }
  return globalThis.__fintrackDbReadyPromise;
}
