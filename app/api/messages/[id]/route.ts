import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import DirectConversation from "@/models/DirectConversation";
import DirectMessage from "@/models/DirectMessage";
import ChatAttachment from "@/models/ChatAttachment";
import User from "@/models/User";
import { isValidObjectId } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    if (!isValidObjectId(params.id)) {
      return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
    }

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const convo = await DirectConversation.findById(params.id).lean();
    if (!convo) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    const myIdStr = user._id.toString();
    const participantIds = (convo.participants || []).map((p: any) => p.toString());
    if (!participantIds.includes(myIdStr)) {
      return NextResponse.json(
        { error: "You do not have access to this encrypted conversation" },
        { status: 403 }
      );
    }

    const peerId = participantIds.find((pid: string) => pid !== myIdStr);
    const peer = peerId
      ? await User.findById(peerId, { name: 1, username: 1, avatar: 1 }).lean()
      : null;

    return NextResponse.json(
      {
        conversation: {
          id: convo._id.toString(),
          currentUserId: myIdStr,
          peer: {
            id: peerId || "",
            name: peer?.name || "Focus Scholar",
            username: peer?.username || "scholar",
            avatar: peer?.avatar || "",
          },
          lastMessageAt: convo.lastMessageAt || null,
          lastMessageE2EE: Boolean(convo.lastMessageE2EE),
          encryption: "AES-256-GCM",
          createdAt: convo.createdAt,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/messages/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to load conversation" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    if (!isValidObjectId(params.id)) {
      return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
    }

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const convo = await DirectConversation.findById(params.id).lean();
    if (!convo) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    const myIdStr = user._id.toString();
    const participantIds = (convo.participants || []).map((p: any) => p.toString());
    if (!participantIds.includes(myIdStr)) {
      return NextResponse.json(
        { error: "You do not have access to delete this conversation" },
        { status: 403 }
      );
    }

    await Promise.all([
      DirectMessage.deleteMany({ conversationId: convo._id }),
      ChatAttachment.deleteMany({ scope: "dm", scopeId: convo._id }),
      DirectConversation.findByIdAndDelete(convo._id),
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/messages/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete conversation" },
      { status: 500 }
    );
  }
}
