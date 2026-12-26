import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import GroupMember from "@/models/GroupMember";
import { isValidObjectId } from "@/lib/security";

export const dynamic = "force-dynamic";

const presenceSchema = z.object({
  focusStatus: z.enum(["studying", "break", "idle"]),
  activeTask: z.string().trim().max(120).optional().default(""),
  startedAt: z.string().optional().nullable(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    if (!isValidObjectId(params.id)) {
      return NextResponse.json({ error: "Invalid group ID" }, { status: 400 });
    }

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = presenceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid presence payload" }, { status: 400 });
    }

    await connectToDatabase();
    const existing = await GroupMember.findOne({ groupId: params.id, userId: user._id });
    if (!existing) {
      return NextResponse.json({ error: "Not a member of this group" }, { status: 403 });
    }

    const now = new Date();
    existing.focusStatus = parsed.data.focusStatus;
    existing.activeTask = parsed.data.focusStatus === "idle" ? "" : parsed.data.activeTask;
    existing.lastHeartbeatAt = now;

    if (parsed.data.focusStatus === "studying") {
      const requestedStart = parsed.data.startedAt ? new Date(parsed.data.startedAt) : null;
      if (requestedStart && !Number.isNaN(requestedStart.getTime())) {
        existing.activeStartedAt = requestedStart;
      } else if (!existing.activeStartedAt) {
        existing.activeStartedAt = now;
      }
    } else {
      existing.activeStartedAt = null;
    }

    await existing.save();

    return NextResponse.json({
      success: true,
      focusStatus: existing.focusStatus,
      activeTask: existing.activeTask,
      activeStartedAt: existing.activeStartedAt,
      lastHeartbeatAt: existing.lastHeartbeatAt,
    });
  } catch (error: any) {
    console.error("POST /api/groups/[id]/presence error:", error);
    return NextResponse.json({ error: "Failed to update presence" }, { status: 500 });
  }
}
