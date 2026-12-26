import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudyGroup, { GROUP_SUBJECTS } from "@/models/StudyGroup";
import GroupMember from "@/models/GroupMember";
import { generateInviteCode, generateWrappedGroupKey } from "@/lib/group-crypto";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const createGroupSchema = z.object({
  name: z.string().trim().min(2, "Group name must be at least 2 characters").max(80),
  description: z.string().trim().max(400).optional().default(""),
  subject: z.string().trim().min(1).max(40).optional().default("General"),
  visibility: z.enum(["public", "private"]).default("public"),
  maxMembers: z.coerce.number().int().min(2).max(100).optional().default(50),
  goalHoursPerWeek: z.coerce.number().min(1).max(100).optional().default(10),
  pinnedNotice: z.string().trim().max(300).optional().default(""),
});

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const user = session?.user ? await getAuthenticatedUser(session) : null;

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().slice(0, 80);
    const subject = (searchParams.get("subject") || "All").trim();

    await connectToDatabase();

    const activeCutoff = new Date(Date.now() - 2 * 60 * 1000);

    let myGroups: any[] = [];
    const joinedIds = new Set<string>();

    if (user) {
      const memberships = await GroupMember.find({ userId: user._id }).lean();
      const myGroupIds = memberships.map((m) => m.groupId);
      myGroupIds.forEach((id) => joinedIds.add(id.toString()));

      if (myGroupIds.length > 0) {
        const [groups, memberStats] = await Promise.all([
          StudyGroup.find({ _id: { $in: myGroupIds } })
            .sort({ updatedAt: -1 })
            .lean(),
          GroupMember.aggregate([
            { $match: { groupId: { $in: myGroupIds } } },
            {
              $group: {
                _id: "$groupId",
                totalMembers: { $sum: 1 },
                studyingNow: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ["$focusStatus", "studying"] },
                          { $gte: ["$lastHeartbeatAt", activeCutoff] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                onlineNow: {
                  $sum: {
                    $cond: [{ $gte: ["$lastHeartbeatAt", activeCutoff] }, 1, 0],
                  },
                },
              },
            },
          ]),
        ]);

        const membershipMap = new Map(memberships.map((m) => [m.groupId.toString(), m]));
        const statsMap = new Map(memberStats.map((s) => [s._id.toString(), s]));

        myGroups = groups.map((g: any) => {
          const idStr = g._id.toString();
          const st = statsMap.get(idStr);
          const mem = membershipMap.get(idStr);
          return {
            id: idStr,
            name: g.name,
            description: g.description,
            subject: g.subject,
            visibility: g.visibility,
            inviteCode: g.inviteCode,
            maxMembers: g.maxMembers,
            goalHoursPerWeek: g.goalHoursPerWeek,
            pinnedNotice: g.pinnedNotice,
            memberCount: st?.totalMembers ?? g.memberCount ?? 1,
            studyingNow: st?.studyingNow ?? 0,
            onlineNow: st?.onlineNow ?? 0,
            myRole: mem?.role || "member",
            isMember: true,
            updatedAt: g.updatedAt,
          };
        });
      }
    }

    // Public groups for discovery
    const publicFilter: any = { visibility: "public" };
    if (subject && subject !== "All") {
      publicFilter.subject = subject;
    }
    if (q) {
      const safeRegex = new RegExp(escapeRegex(q), "i");
      publicFilter.$or = [{ name: safeRegex }, { description: safeRegex }, { subject: safeRegex }];
    }

    const publicDocs = await StudyGroup.find(publicFilter)
      .sort({ memberCount: -1, updatedAt: -1 })
      .limit(40)
      .lean();

    const publicIds = publicDocs.map((g: any) => g._id);
    const publicStats =
      publicIds.length > 0
        ? await GroupMember.aggregate([
            { $match: { groupId: { $in: publicIds } } },
            {
              $group: {
                _id: "$groupId",
                totalMembers: { $sum: 1 },
                studyingNow: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ["$focusStatus", "studying"] },
                          { $gte: ["$lastHeartbeatAt", activeCutoff] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                onlineNow: {
                  $sum: {
                    $cond: [{ $gte: ["$lastHeartbeatAt", activeCutoff] }, 1, 0],
                  },
                },
              },
            },
          ])
        : [];
    const pubStatsMap = new Map(publicStats.map((s) => [s._id.toString(), s]));

    const publicGroups = publicDocs.map((g: any) => {
      const idStr = g._id.toString();
      const st = pubStatsMap.get(idStr);
      const isMember = joinedIds.has(idStr);
      return {
        id: idStr,
        name: g.name,
        description: g.description,
        subject: g.subject,
        visibility: g.visibility,
        maxMembers: g.maxMembers,
        goalHoursPerWeek: g.goalHoursPerWeek,
        memberCount: st?.totalMembers ?? g.memberCount ?? 1,
        studyingNow: st?.studyingNow ?? 0,
        onlineNow: st?.onlineNow ?? 0,
        isMember,
        updatedAt: g.updatedAt,
      };
    });

    return NextResponse.json(
      {
        myGroups,
        publicGroups,
        subjects: GROUP_SUBJECTS,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/groups error:", error);
    return NextResponse.json({ error: "Failed to load study groups" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "groups:create",
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Please sign in to create a study group" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = createGroupSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.errors[0]?.message || "Invalid group details";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    await connectToDatabase();

    // Generate unique invite code
    let inviteCode = generateInviteCode();
    for (let i = 0; i < 6; i++) {
      const exists = await StudyGroup.exists({ inviteCode });
      if (!exists) break;
      inviteCode = generateInviteCode();
    }

    // Envelope-encrypt a fresh 256-bit group key for AES-256-GCM chat storage
    const wrapped = generateWrappedGroupKey();

    const group = await StudyGroup.create({
      name: parsed.data.name,
      description: parsed.data.description,
      subject: parsed.data.subject,
      visibility: parsed.data.visibility,
      inviteCode,
      ownerId: user._id,
      maxMembers: parsed.data.maxMembers,
      goalHoursPerWeek: parsed.data.goalHoursPerWeek,
      pinnedNotice: parsed.data.pinnedNotice,
      memberCount: 1,
      wrappedGroupKey: wrapped.wrappedGroupKey,
      keyIv: wrapped.keyIv,
      keyTag: wrapped.keyTag,
      keyVersion: wrapped.keyVersion,
    });

    await GroupMember.create({
      groupId: group._id,
      userId: user._id,
      role: "owner",
      focusStatus: "idle",
      activeTask: "",
      lastHeartbeatAt: new Date(),
    });

    return NextResponse.json(
      {
        id: group._id.toString(),
        name: group.name,
        description: group.description,
        subject: group.subject,
        visibility: group.visibility,
        inviteCode: group.inviteCode,
        maxMembers: group.maxMembers,
        goalHoursPerWeek: group.goalHoursPerWeek,
        pinnedNotice: group.pinnedNotice,
        memberCount: 1,
        myRole: "owner",
        isMember: true,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("POST /api/groups error:", error);
    return NextResponse.json(
      { error: error?.message?.includes("GROUPS_ENCRYPTION_KEY") ? error.message : "Failed to create study group" },
      { status: 500 }
    );
  }
}
