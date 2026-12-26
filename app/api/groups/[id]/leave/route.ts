import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudyGroup from "@/models/StudyGroup";
import GroupMember from "@/models/GroupMember";
import GroupMessage from "@/models/GroupMessage";
import ChatAttachment from "@/models/ChatAttachment";
import { isValidObjectId } from "@/lib/security";
import { invalidateCacheKeysAsync } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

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

    const { searchParams } = new URL(req.url);
    const kickMemberUserId = searchParams.get("memberId");

    await connectToDatabase();
    const group = await StudyGroup.findById(params.id);
    if (!group) {
      return NextResponse.json({ error: "Study group not found" }, { status: 404 });
    }

    const myMembership = await GroupMember.findOne({ groupId: group._id, userId: user._id });
    if (!myMembership) {
      return NextResponse.json({ error: "Not a member of this group" }, { status: 403 });
    }

    // Owner/admin kicking another member
    if (kickMemberUserId !== null) {
      if (!isValidObjectId(kickMemberUserId)) {
        return NextResponse.json({ error: "Invalid member ID" }, { status: 400 });
      }
      if (kickMemberUserId !== user._id.toString()) {
        if (myMembership.role !== "owner" && myMembership.role !== "admin") {
          return NextResponse.json({ error: "Only owner/admin can remove members" }, { status: 403 });
        }
        if (kickMemberUserId === group.ownerId.toString()) {
          return NextResponse.json({ error: "Cannot remove the group owner" }, { status: 400 });
        }
        const targetMembership = await GroupMember.findOne({
          groupId: group._id,
          userId: kickMemberUserId,
        }).lean();
        if (!targetMembership) {
          return NextResponse.json({ error: "Member not found in group" }, { status: 404 });
        }
        if (myMembership.role === "admin" && targetMembership.role !== "member") {
          return NextResponse.json(
            { error: "Admins can only remove regular members" },
            { status: 403 }
          );
        }
        await GroupMember.findOneAndDelete({ groupId: group._id, userId: kickMemberUserId });
        const remainingCount = await GroupMember.countDocuments({ groupId: group._id });
        group.memberCount = Math.max(1, remainingCount);
        await group.save();
        await invalidateCacheKeysAsync([`groupLeaderboard:${params.id}`]);
        return NextResponse.json({ success: true, removed: kickMemberUserId });
      }
    }

    // Leaving the group oneself
    await GroupMember.findOneAndDelete({ groupId: group._id, userId: user._id });
    const remaining = await GroupMember.find({ groupId: group._id }).sort({ joinedAt: 1 });

    if (remaining.length === 0) {
      await Promise.all([
        StudyGroup.findByIdAndDelete(group._id),
        GroupMessage.deleteMany({ groupId: group._id }),
        ChatAttachment.deleteMany({ scope: "group", scopeId: group._id }),
        invalidateCacheKeysAsync([`groupLeaderboard:${params.id}`]),
      ]);
      return NextResponse.json({ success: true, groupDeleted: true });
    }

    if (group.ownerId.toString() === user._id.toString()) {
      const nextOwner = remaining[0];
      nextOwner.role = "owner";
      await nextOwner.save();
      group.ownerId = nextOwner.userId;
    }

    group.memberCount = remaining.length;
    await group.save();
    await invalidateCacheKeysAsync([`groupLeaderboard:${params.id}`]);

    return NextResponse.json({ success: true, groupDeleted: false });
  } catch (error: any) {
    console.error("POST /api/groups/[id]/leave error:", error);
    return NextResponse.json({ error: "Failed to leave group" }, { status: 500 });
  }
}
