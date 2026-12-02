import { NextResponse } from "next/server";
import { ensureDbReady, getDatabaseStatus } from "@/db";
import { hasAnyUsers } from "@/lib/auth";

export async function GET() {
  try {
    await ensureDbReady();
    const [initialized] = await Promise.all([hasAnyUsers()]);
    const dbStatus = getDatabaseStatus();
    return NextResponse.json({
      ok: true,
      currency: "MYR",
      storage: dbStatus.storage,
      initialized,
    });
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json(
      { ok: false, error: "Database unavailable" },
      { status: 500 }
    );
  }
}
