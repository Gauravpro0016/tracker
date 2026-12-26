import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { runScheduledBackupForUser } from "@/lib/google-drive-backup";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "backup:google:autorun",
      limit: 6,
      windowMs: 60 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await runScheduledBackupForUser(user._id.toString());
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    console.error("POST /api/backup/google/auto-run error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Auto-backup failed" },
      { status: 500 }
    );
  }
}
