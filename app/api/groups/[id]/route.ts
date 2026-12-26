import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudyGroup from "@/models/StudyGroup";
import GroupMember from "@/models/GroupMember";
import GroupMessage from "@/models/GroupMessage";
import ChatAttachment from "@/models/ChatAttachment";
import StudySession from "@/models/StudySession";
import User from "@/models/User";
import { isValidObjectId } from "@/lib/security";
import { calculateStreaks } from "@/lib/streak";
import { generateInviteCode } from "@/lib/group-crypto";
import { getOrSetCache, invalidateCacheKeysAsync } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

const updateGroupSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  subject: z.string().trim().min(1).max(40).optional(),
  visibility: z.enum(["public", "private"]).optional(),
  maxMembers: z.coerce.number().int().min(2).max(100).optional(),
  goalHoursPerWeek: z.coerce.number().min(1).max(100).optional(),
  pinnedNotice: z.string().trim().max(300).optional(),
  regenerateInviteCode: z.boolean().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    if (!isValidObjectId(params.id)) {
      return NextResponse.json({ error: "Invalid group ID" }, { status: 400 });
    }

    const session = await auth();
    const user = session?.user ? await getAuthenticatedUser(session) : null;

    await connectToDatabase();

    const group = await StudyGroup.findById(params.id).lean();
    if (!group) {
      return NextResponse.json({ error: "Study group not found" }, { status: 404 });
    }

    const myMembership = user
      ? await GroupMember.findOne({ groupId: group._id, userId: user._id }).lean()
      : null;

    if (group.visibility === "private" && !myMembership) {
      return NextResponse.json(
        { error: "This study group is private. Join using its invite code." },
        { status: 403 }
      );
    }

    const members = await GroupMember.find({ groupId: group._id })
      .sort({ role: 1, joinedAt: 1 })
      .lean();
    const memberUserIds = members.map((m) => m.userId);
    const activeCutoff = Date.now() - 2 * 60 * 1000;

    const users =
      memberUserIds.length > 0
        ? await User.find(
            { _id: { $in: memberUserIds } },
            { name: 1, username: 1, avatar: 1, timezone: 1, settings: 1 }
          ).lean()
        : [];
    const userMap = new Map(users.map((u: any) => [u._id.toString(), u]));

    // Cache weekly study totals & streaks for this group briefly (20s)
    const { data: memberStats } = await getOrSetCache<Record<string, { weekSeconds: number; weekHours: number; weekSessions: number; streak: number }>>(
      `groupLeaderboard:${group._id.toString()}`,
      20 * 1000,
      async () => {
        if (memberUserIds.length === 0) return {};
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const yearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);

        const [weekAgg, streakSessions] = await Promise.all([
          StudySession.aggregate([
            {
              $match: {
                userId: { $in: memberUserIds },
                startedAt: { $gte: weekAgo },
              },
            },
            {
              $group: {
                _id: "$userId",
                totalSeconds: { $sum: "$durationSeconds" },
                sessionsCount: { $sum: 1 },
              },
            },
          ]),
          StudySession.find(
            {
              userId: { $in: memberUserIds },
              startedAt: { $gte: yearAgo },
            },
            { userId: 1, startedAt: 1, durationSeconds: 1 }
          ).lean(),
        ]);

        const weekMap = new Map(weekAgg.map((w: any) => [w._id.toString(), w]));
        const sessionsByUser = new Map<string, Array<{ startedAt: Date; durationSeconds: number }>>();
        for (const s of streakSessions as any[]) {
          const uid = s.userId.toString();
          if (!sessionsByUser.has(uid)) sessionsByUser.set(uid, []);
          sessionsByUser.get(uid)!.push({ startedAt: s.startedAt, durationSeconds: s.durationSeconds });
        }

        const out: Record<string, { weekSeconds: number; weekHours: number; weekSessions: number; streak: number }> = {};
        for (const uidObj of memberUserIds) {
          const uid = uidObj.toString();
          const uDoc: any = userMap.get(uid);
          const wk = weekMap.get(uid);
          const secs = wk?.totalSeconds || 0;
          const streak = calculateStreaks(
            sessionsByUser.get(uid) || [],
            uDoc?.timezone || "UTC",
            uDoc?.settings?.dailyMinimumMinutes || 15
          ).currentStreak;
          out[uid] = {
            weekSeconds: secs,
            weekHours: Number((secs / 3600).toFixed(1)),
            weekSessions: wk?.sessionsCount || 0,
            streak,
          };
        }
        return out;
      }
    );

    const enrichedMembers = members.map((m: any) => {
      const uid = m.userId.toString();
      const u: any = userMap.get(uid);
      const isOnline = m.lastHeartbeatAt && new Date(m.lastHeartbeatAt).getTime() >= activeCutoff;
      const st = memberStats?.[uid] || { weekSeconds: 0, weekHours: 0, weekSessions: 0, streak: 0 };

      return {
        memberId: m._id.toString(),
        userId: uid,
        name: u?.name || "Focus Scholar",
        username: u?.username || "scholar",
        avatar: u?.avatar || "",
        role: m.role,
        joinedAt: m.joinedAt,
        isOnline,
        focusStatus: isOnline ? m.focusStatus : "idle",
        activeTask: isOnline ? m.activeTask || "" : "",
        activeStartedAt: isOnline && m.focusStatus === "studying" ? m.activeStartedAt : null,
        lastHeartbeatAt: m.lastHeartbeatAt,
        weekSeconds: st.weekSeconds,
        weekHours: st.weekHours,
        weekSessions: st.weekSessions,
        streak: st.streak,
      };
    });

    const leaderboard = [...enrichedMembers]
      .sort((a, b) => b.weekSeconds - a.weekSeconds || b.streak - a.streak)
      .map((m, idx) => ({ ...m, rank: idx + 1 }));

    const totalGroupWeekHours = Number(
      (enrichedMembers.reduce((sum, m) => sum + m.weekSeconds, 0) / 3600).toFixed(1)
    );

    return NextResponse.json(
      {
        group: {
          id: group._id.toString(),
          name: group.name,
          description: group.description,
          subject: group.subject,
          visibility: group.visibility,
          inviteCode: myMembership ? group.inviteCode : undefined,
          ownerId: group.ownerId.toString(),
          maxMembers: group.maxMembers,
          goalHoursPerWeek: group.goalHoursPerWeek,
          pinnedNotice: group.pinnedNotice,
          memberCount: enrichedMembers.length,
          studyingNow: enrichedMembers.filter((m) => m.isOnline && m.focusStatus === "studying").length,
          onlineNow: enrichedMembers.filter((m) => m.isOnline).length,
          totalGroupWeekHours,
          isMember: Boolean(myMembership),
          myRole: myMembership?.role || null,
          currentUserId: user?._id.toString() || null,
          encryption: "AES-256-GCM",
          createdAt: group.createdAt,
        },
        members: enrichedMembers,
        leaderboard,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/groups/[id] error:", error);
    return NextResponse.json({ error: "Failed to load group room" }, { status: 500 });
  }
}

export async function PATCH(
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
    const parsed = updateGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const membership = await GroupMember.findOne({ groupId: params.id, userId: user._id }).lean();
    if (!membership || (membership.role !== "owner" && membership.role !== "admin")) {
      return NextResponse.json({ error: "Only the group owner or admin can update settings" }, { status: 403 });
    }

    const updates: Record<string, any> = {};
    for (const k of ["name", "description", "subject", "visibility", "maxMembers", "goalHoursPerWeek", "pinnedNotice"] as const) {
      if (parsed.data[k] !== undefined) updates[k] = parsed.data[k];
    }
    if (parsed.data.regenerateInviteCode) {
      let nextCode = generateInviteCode();
      for (let i = 0; i < 6; i++) {
        const exists = await StudyGroup.exists({ inviteCode: nextCode });
        if (!exists) break;
        nextCode = generateInviteCode();
      }
      updates.inviteCode = nextCode;
    }

    const updated = await StudyGroup.findByIdAndUpdate(
      params.id,
      { $set: updates },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: "Study group not found" }, { status: 404 });
    }

    return NextResponse.json({
      id: updated._id.toString(),
      name: updated.name,
      description: updated.description,
      subject: updated.subject,
      visibility: updated.visibility,
      inviteCode: updated.inviteCode,
      maxMembers: updated.maxMembers,
      goalHoursPerWeek: updated.goalHoursPerWeek,
      pinnedNotice: updated.pinnedNotice,
    });
  } catch (error: any) {
    console.error("PATCH /api/groups/[id] error:", error);
    return NextResponse.json({ error: "Failed to update group" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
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

    await connectToDatabase();
    const group = await StudyGroup.findById(params.id).lean();
    if (!group) {
      return NextResponse.json({ error: "Study group not found" }, { status: 404 });
    }
    if (group.ownerId.toString() !== user._id.toString()) {
      return NextResponse.json({ error: "Only the group owner can delete this group" }, { status: 403 });
    }

    await Promise.all([
      StudyGroup.findByIdAndDelete(params.id),
      GroupMember.deleteMany({ groupId: params.id }),
      GroupMessage.deleteMany({ groupId: params.id }),
      ChatAttachment.deleteMany({ scope: "group", scopeId: params.id }),
      invalidateCacheKeysAsync([`groupLeaderboard:${params.id}`]),
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/groups/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete group" }, { status: 500 });
  }
}
