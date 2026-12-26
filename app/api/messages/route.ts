import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import DirectConversation from "@/models/DirectConversation";
import User from "@/models/User";
import { isValidObjectId } from "@/lib/security";
import { generateWrappedGroupKey } from "@/lib/group-crypto";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const myIdStr = user._id.toString();
    const convos = await DirectConversation.find({ participants: user._id })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(50)
      .lean();

    const peerIds = Array.from(
      new Set(
        convos
          .map((c: any) =>
            (c.participants || [])
              .map((p: any) => p.toString())
              .find((pid: string) => pid !== myIdStr)
          )
          .filter(Boolean)
      )
    );

    const peers =
      peerIds.length > 0
        ? await User.find(
            { _id: { $in: peerIds } },
            { name: 1, username: 1, avatar: 1 }
          ).lean()
        : [];
    const peerMap = new Map(peers.map((p: any) => [p._id.toString(), p]));

    const conversations = convos
      .map((c: any) => {
        const peerId = (c.participants || [])
          .map((p: any) => p.toString())
          .find((pid: string) => pid !== myIdStr);
        if (!peerId) return null;
        const peer = peerMap.get(peerId);
        return {
          id: c._id.toString(),
          peer: {
            id: peerId,
            name: peer?.name || "Focus Scholar",
            username: peer?.username || "scholar",
            avatar: peer?.avatar || "",
          },
          lastMessageAt: c.lastMessageAt || null,
          lastMessageE2EE: Boolean(c.lastMessageE2EE),
          updatedAt: c.updatedAt,
          encryption: "AES-256-GCM",
        };
      })
      .filter(Boolean);

    return NextResponse.json(
      { conversations },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/messages error:", error);
    return NextResponse.json(
      { error: "Failed to load direct conversations" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "dm:start",
      limit: 30,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to send encrypted direct messages" },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawUserId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const rawUsername =
      typeof body?.username === "string"
        ? body.username.trim().replace(/^@+/, "").toLowerCase()
        : "";

    await connectToDatabase();

    let target: any = null;
    if (rawUserId) {
      if (!isValidObjectId(rawUserId)) {
        return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
      }
      target = await User.findById(rawUserId, { name: 1, username: 1, avatar: 1 }).lean();
    } else if (rawUsername) {
      if (!/^[a-z0-9._-]{2,40}$/i.test(rawUsername)) {
        return NextResponse.json({ error: "Invalid username" }, { status: 400 });
      }
      target = await User.findOne(
        { username: rawUsername },
        { name: 1, username: 1, avatar: 1 }
      ).lean();
    } else {
      return NextResponse.json(
        { error: "Specify a username or user ID" },
        { status: 400 }
      );
    }

    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const myIdStr = user._id.toString();
    const targetIdStr = target._id.toString();
    if (myIdStr === targetIdStr) {
      return NextResponse.json(
        { error: "Cannot start a direct chat with yourself" },
        { status: 400 }
      );
    }

    const participantKey = [myIdStr, targetIdStr].sort().join(":");

    let convo: {
      _id: { toString(): string };
      lastMessageAt?: Date | null;
      lastMessageE2EE?: boolean;
    } | null = await DirectConversation.findOne({ participantKey }).lean();
    if (!convo) {
      const wrapped = generateWrappedGroupKey();
      try {
        const created = await DirectConversation.create({
          participants: [user._id, target._id],
          participantKey,
          wrappedKey: wrapped.wrappedGroupKey,
          keyIv: wrapped.keyIv,
          keyTag: wrapped.keyTag,
          keyVersion: wrapped.keyVersion,
        });
        convo = {
          _id: created._id,
          lastMessageAt: created.lastMessageAt,
          lastMessageE2EE: created.lastMessageE2EE,
        };
      } catch (err: any) {
        // Handle concurrent duplicate-key race gracefully
        if (err?.code === 11000) {
          convo = await DirectConversation.findOne({ participantKey }).lean();
        } else {
          throw err;
        }
      }
    }

    if (!convo) {
      return NextResponse.json(
        { error: "Failed to open encrypted conversation" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      conversation: {
        id: convo._id.toString(),
        peer: {
          id: targetIdStr,
          name: target.name || "Focus Scholar",
          username: target.username || "scholar",
          avatar: target.avatar || "",
        },
        lastMessageAt: convo.lastMessageAt || null,
        lastMessageE2EE: Boolean(convo.lastMessageE2EE),
        encryption: "AES-256-GCM",
      },
    });
  } catch (error: any) {
    console.error("POST /api/messages error:", error);
    return NextResponse.json(
      {
        error: error?.message?.includes("GROUPS_ENCRYPTION_KEY")
          ? error.message
          : "Failed to start encrypted direct chat",
      },
      { status: 500 }
    );
  }
}
