import { NextResponse } from "next/server";
import { db, ensureDbReady, getDatabaseStatus } from "@/db";
import { users } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureDbReady();
    const userRows = await db.select({ id: users.id }).from(users);
    const dbStatus = getDatabaseStatus();
    return NextResponse.json(
      {
        ok: true,
        currency: "MYR",
        storage: dbStatus.storage,
        env: process.env.VERCEL_ENV || "local",
        usersCount: userRows.length,
        initialized: userRows.length > 0,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json(
      { ok: false, error: "Database unavailable" },
      { status: 500 }
    );
  }
}
