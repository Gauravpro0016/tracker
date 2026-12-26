import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudyGroup from "@/models/StudyGroup";
import GroupMember from "@/models/GroupMember";
import { isValidObjectId } from "@/lib/security";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { invalidateCacheKeysAsync } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "groups:join",
      limit: 20,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Please sign in to join a study group" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const rawCode = typeof body?.inviteCode === "string" ? body.inviteCode.trim().toUpperCase() : "";
    const rawGroupId = typeof body?.groupId === "string" ? body.groupId.trim() : "";

    await connectToDatabase();

    let group = null;
    if (rawCode) {
      if (!/^[A-Z0-9-]{4,20}$/.test(rawCode)) {
        return NextResponse.json({ error: "Invalid invite code format" }, { status: 400 });
      }
      group = await StudyGroup.findOne({ inviteCode: rawCode });
      if (!group) {
        return NextResponse.json({ error: "No study group found with that invite code" }, { status: 404 });
      }
    } else if (rawGroupId && isValidObjectId(rawGroupId)) {
      group = await StudyGroup.findById(rawGroupId);
      if (!group) {
        return NextResponse.json({ error: "Study group not found" }, { status: 404 });
      }
      if (group.visibility === "private") {
        return NextResponse.json(
          { error: "This group is private. Join using its invite code." },
          { status: 403 }
        );
      }
    } else {
      return NextResponse.json({ error: "Provide an invite code or group ID" }, { status: 400 });
    }

    const existing = await GroupMember.findOne({ groupId: group._id, userId: user._id }).lean();
    if (existing) {
      return NextResponse.json({
        success: true,
        alreadyMember: true,
        groupId: group._id.toString(),
        name: group.name,
      });
    }

    const reserved = await StudyGroup.findOneAndUpdate(
      { _id: group._id, memberCount: { $lt: group.maxMembers } },
      { $inc: { memberCount: 1 } },
      { new: true }
    );
    if (!reserved) {
      return NextResponse.json(
        { error: `This group is full (${group.maxMembers}/${group.maxMembers} members)` },
        { status: 409 }
      );
    }

    try {
      await GroupMember.create({
        groupId: group._id,
        userId: user._id,
        role: "member",
        focusStatus: "idle",
        activeTask: "",
        lastHeartbeatAt: new Date(),
      });
    } catch (err: any) {
      await StudyGroup.findByIdAndUpdate(group._id, { $inc: { memberCount: -1 } });
      if (err?.code === 11000) {
        return NextResponse.json({
          success: true,
          alreadyMember: true,
          groupId: group._id.toString(),
          name: group.name,
        });
      }
      throw err;
    }

    await invalidateCacheKeysAsync([`groupLeaderboard:${group._id.toString()}`]);

    return NextResponse.json({
      success: true,
      alreadyMember: false,
      groupId: group._id.toString(),
      name: group.name,
    });
  } catch (error: any) {
    console.error("POST /api/groups/join error:", error);
    return NextResponse.json({ error: "Failed to join study group" }, { status: 500 });
  }
}
