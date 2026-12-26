import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import {
  isGoogleDriveConfigured,
  runScheduledBackupForUser,
} from "@/lib/google-drive-backup";

export const dynamic = "force-dynamic";

/**
 * Optional headless scheduled backup endpoint.
 * Trigger with Authorization: Bearer <CRON_SECRET> from Vercel Cron or any external scheduler.
 */
export async function GET(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim() || "";
    const authHeader = req.headers.get("authorization") || "";
    const expected = `Bearer ${cronSecret}`;
    const a = Buffer.from(authHeader);
    const b = Buffer.from(expected);
    if (!cronSecret || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isGoogleDriveConfigured()) {
      return NextResponse.json({ ok: true, processed: 0, note: "Drive not configured" });
    }

    await connectToDatabase();
    const now = new Date();
    const dueUsers = await User.find(
      {
        "googleDriveBackup.connected": true,
        "googleDriveBackup.schedule": { $in: ["daily", "weekly", "monthly"] },
        $or: [
          { "googleDriveBackup.nextBackupAt": null },
          { "googleDriveBackup.nextBackupAt": { $lte: now } },
        ],
      },
      { _id: 1 }
    )
      .limit(50)
      .lean();

    let backedUp = 0;
    let failed = 0;
    for (const u of dueUsers as any[]) {
      try {
        const res = await runScheduledBackupForUser(u._id.toString());
        if (res.ran) backedUp++;
      } catch {
        failed++;
      }
    }

    return NextResponse.json({
      ok: true,
      due: dueUsers.length,
      backedUp,
      failed,
    });
  } catch (error) {
    console.error("GET /api/backup/google/cron error:", error);
    return NextResponse.json({ error: "Cron run failed" }, { status: 500 });
  }
}
