import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSignedShortcutBuffer } from "@/lib/published-shortcut";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const buffer = await getSignedShortcutBuffer();
  if (!buffer) {
    return NextResponse.json(
      { error: "No signed shortcut has been published yet." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition":
        'attachment; filename="FinTrack Apple Pay.shortcut"',
      "Cache-Control": "no-store",
    },
  });
}
