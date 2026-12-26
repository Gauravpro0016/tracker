import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { restoreUserBackupPayload } from "@/lib/google-drive-backup";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_BACKUP_BYTES = 8 * 1024 * 1024; // 8 MB safety limit

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "backup:restore",
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const declaredLen = Number(req.headers.get("content-length") || "0");
    if (!Number.isFinite(declaredLen) || declaredLen > MAX_BACKUP_BYTES) {
      return NextResponse.json(
        { error: "Backup file is too large (max 8 MB)." },
        { status: 413 }
      );
    }

    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_BACKUP_BYTES) {
      return NextResponse.json(
        { error: "Backup file is too large (max 8 MB)." },
        { status: 413 }
      );
    }

    let body: any = {};
    try {
      body = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: "Invalid JSON backup file." }, { status: 400 });
    }

    const mode = body?.mode === "replace" ? "replace" : "merge";
    const payload = body?.payload || body;

    const { restored } = await restoreUserBackupPayload(
      user._id.toString(),
      payload,
      mode
    );

    return NextResponse.json({
      success: true,
      mode,
      restored,
    });
  } catch (error: any) {
    console.error("POST /api/backup/restore error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to restore backup" },
      { status: 400 }
    );
  }
}
