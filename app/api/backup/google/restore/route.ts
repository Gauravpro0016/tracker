import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import {
  refreshGoogleDriveAccessToken,
  downloadGoogleDriveBackup,
  restoreUserBackupPayload,
} from "@/lib/google-drive-backup";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "backup:google:restore",
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const requestedFileId = typeof body?.fileId === "string" ? body.fileId.trim() : "";
    if (requestedFileId && !/^[A-Za-z0-9_-]{8,128}$/.test(requestedFileId)) {
      return NextResponse.json({ error: "Invalid Google Drive file ID" }, { status: 400 });
    }
    const mode = body?.mode === "replace" ? "replace" : "merge";

    const userId = user._id.toString();
    const { accessToken, lastBackupFileId } = await refreshGoogleDriveAccessToken(userId);
    const targetFileId = requestedFileId || lastBackupFileId;
    if (!targetFileId) {
      return NextResponse.json(
        { error: "No Google Drive backup file found yet." },
        { status: 404 }
      );
    }

    const payload = await downloadGoogleDriveBackup(accessToken, targetFileId);
    const { restored } = await restoreUserBackupPayload(userId, payload, mode);

    return NextResponse.json({
      success: true,
      mode,
      restored,
    });
  } catch (error: any) {
    console.error("POST /api/backup/google/restore error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to restore backup from Google Drive" },
      { status: 500 }
    );
  }
}
