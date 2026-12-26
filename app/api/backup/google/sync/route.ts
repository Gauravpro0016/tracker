import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import {
  isGoogleDriveConfigured,
  buildUserBackupPayload,
  refreshGoogleDriveAccessToken,
  uploadBackupToGoogleDrive,
  computeNextBackupAt,
  type BackupSchedule,
} from "@/lib/google-drive-backup";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "backup:google:sync",
      limit: 12,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isGoogleDriveConfigured()) {
      return NextResponse.json(
        { error: "Google Drive OAuth is not configured on this server." },
        { status: 503 }
      );
    }

    const userId = user._id.toString();
    const body = await req.json().catch(() => ({}));
    const createNewSnapshot = Boolean(body?.newSnapshot);

    const { accessToken, lastBackupFileId } = await refreshGoogleDriveAccessToken(userId);
    const payload = await buildUserBackupPayload(userId);
    const jsonString = JSON.stringify(payload, null, 2);

    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = createNewSnapshot
      ? `focusdesk-backup-${dateStamp}-${Date.now().toString().slice(-4)}.json`
      : "focusdesk-backup.json";

    const uploaded = await uploadBackupToGoogleDrive({
      accessToken,
      jsonString,
      fileName,
      existingFileId: createNewSnapshot ? undefined : lastBackupFileId || undefined,
    });

    const now = new Date();
    await connectToDatabase();
    const existing = await User.findById(user._id, {
      "googleDriveBackup.schedule": 1,
    }).lean();
    const schedule: BackupSchedule =
      (existing as any)?.googleDriveBackup?.schedule || "manual";
    const nextBackupAt = computeNextBackupAt(schedule, now);

    await User.findByIdAndUpdate(user._id, {
      $set: {
        "googleDriveBackup.lastBackupAt": now,
        "googleDriveBackup.lastBackupFileId": uploaded.id,
        "googleDriveBackup.lastBackupFileName": uploaded.name,
        "googleDriveBackup.lastBackupSizeBytes": uploaded.sizeBytes,
        "googleDriveBackup.nextBackupAt": nextBackupAt,
      },
    });

    return NextResponse.json({
      success: true,
      file: {
        id: uploaded.id,
        name: uploaded.name,
        sizeBytes: uploaded.sizeBytes,
      },
      lastBackupAt: now.toISOString(),
      counts: payload.counts,
    });
  } catch (error: any) {
    console.error("POST /api/backup/google/sync error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to save backup to Google Drive" },
      { status: 500 }
    );
  }
}
