import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { refreshGoogleDriveAccessToken } from "@/lib/google-drive-backup";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Best-effort revoke at Google before wiping stored encrypted token
    try {
      const { accessToken } = await refreshGoogleDriveAccessToken(user._id.toString());
      await fetch(
        `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(accessToken)}`,
        { method: "POST" }
      );
    } catch {
      // already expired/revoked — safe to continue wiping locally
    }

    await connectToDatabase();
    await User.findByIdAndUpdate(user._id, {
      $set: {
        "googleDriveBackup.connected": false,
        "googleDriveBackup.email": "",
        "googleDriveBackup.wrappedRefreshToken": "",
        "googleDriveBackup.tokenIv": "",
        "googleDriveBackup.tokenTag": "",
        "googleDriveBackup.schedule": "manual",
        "googleDriveBackup.nextBackupAt": null,
        "googleDriveBackup.lastBackupAt": null,
        "googleDriveBackup.lastBackupFileId": "",
        "googleDriveBackup.lastBackupFileName": "",
        "googleDriveBackup.lastBackupSizeBytes": 0,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("POST /api/backup/google/disconnect error:", error);
    return NextResponse.json(
      { error: "Failed to disconnect Google Drive" },
      { status: 500 }
    );
  }
}
