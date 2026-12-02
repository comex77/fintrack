import { NextResponse } from "next/server";
import { ensureDbReady } from "@/db";

export async function GET() {
  try {
    await ensureDbReady();
    return NextResponse.json({ ok: true, currency: "MYR" });
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json(
      { ok: false, error: "Database unavailable" },
      { status: 500 }
    );
  }
}
