import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { computeNextBackupAt, type BackupSchedule } from "@/lib/google-drive-backup";

export const dynamic = "force-dynamic";

const scheduleSchema = z.object({
  schedule: z.enum(["manual", "daily", "weekly", "monthly"]),
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = scheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Choose manual, daily, weekly, or monthly." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const dbUser = await User.findById(user._id, { googleDriveBackup: 1 }).lean();
    const connected = Boolean((dbUser as any)?.googleDriveBackup?.connected);

    if (parsed.data.schedule !== "manual" && !connected) {
      return NextResponse.json(
        { error: "Connect Google Drive first to enable automatic backups." },
        { status: 403 }
      );
    }

    const schedule: BackupSchedule = parsed.data.schedule;
    const nextBackupAt = computeNextBackupAt(schedule, new Date());

    await User.findByIdAndUpdate(user._id, {
      $set: {
        "googleDriveBackup.schedule": schedule,
        "googleDriveBackup.nextBackupAt": nextBackupAt,
      },
    });

    return NextResponse.json({
      success: true,
      schedule,
      nextBackupAt: nextBackupAt ? nextBackupAt.toISOString() : null,
    });
  } catch (error) {
    console.error("POST /api/backup/google/schedule error:", error);
    return NextResponse.json(
      { error: "Failed to save backup schedule" },
      { status: 500 }
    );
  }
}
