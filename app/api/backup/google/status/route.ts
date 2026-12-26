import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import {
  isGoogleDriveConfigured,
  getGoogleDriveRedirectUri,
  refreshGoogleDriveAccessToken,
  listGoogleDriveBackups,
} from "@/lib/google-drive-backup";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const configured = isGoogleDriveConfigured();
    const redirectUri = getGoogleDriveRedirectUri(req.nextUrl.origin);

    await connectToDatabase();
    const dbUser = await User.findById(user._id, { googleDriveBackup: 1 }).lean();
    const gb = (dbUser as any)?.googleDriveBackup;
    const connected = Boolean(gb?.connected);

    let files: Array<{ id: string; name: string; modifiedTime: string; sizeBytes: number }> = [];
    let tokenIssue = "";

    const includeFiles = req.nextUrl.searchParams.get("includeFiles") === "1";
    if (configured && connected && includeFiles) {
      try {
        const { accessToken } = await refreshGoogleDriveAccessToken(user._id.toString());
        files = await listGoogleDriveBackups(accessToken);
      } catch (err: any) {
        tokenIssue = err?.message || "Could not reach Google Drive";
      }
    }

    return NextResponse.json(
      {
        configured,
        connected,
        email: gb?.email || "",
        lastBackupAt: gb?.lastBackupAt || null,
        lastBackupFileId: gb?.lastBackupFileId || "",
        lastBackupFileName: gb?.lastBackupFileName || "",
        lastBackupSizeBytes: gb?.lastBackupSizeBytes || 0,
        schedule: gb?.schedule || "manual",
        nextBackupAt: gb?.nextBackupAt || null,
        redirectUri,
        files,
        tokenIssue,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/backup/google/status error:", error);
    return NextResponse.json(
      { error: "Failed to check Google Drive status" },
      { status: 500 }
    );
  }
}
