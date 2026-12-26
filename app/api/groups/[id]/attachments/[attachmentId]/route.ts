import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import GroupMember from "@/models/GroupMember";
import ChatAttachment from "@/models/ChatAttachment";
import { isValidObjectId } from "@/lib/security";
import { buildContentDisposition } from "@/lib/chat-attachments";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import {
  refreshGoogleDriveAccessToken,
  downloadChatFileFromGoogleDrive,
} from "@/lib/google-drive-backup";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string; attachmentId: string } }
) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "groups:att",
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    if (!isValidObjectId(params.id) || !isValidObjectId(params.attachmentId)) {
      return NextResponse.json({ error: "Invalid identifier" }, { status: 400 });
    }

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const membership = await GroupMember.findOne({
      groupId: params.id,
      userId: user._id,
    }).lean();
    if (!membership) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const attachment = await ChatAttachment.findOne({
      _id: params.attachmentId,
      scope: "group",
      scopeId: params.id,
    }).lean();

    if (!attachment || !attachment.driveFileId) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    let fileBytes: Buffer;
    try {
      const { accessToken } = await refreshGoogleDriveAccessToken(
        attachment.uploaderId.toString()
      );
      fileBytes = await downloadChatFileFromGoogleDrive(
        accessToken,
        attachment.driveFileId
      );
    } catch {
      return NextResponse.json(
        { error: "File unavailable (sender disconnected Google Drive or removed the file)." },
        { status: 404 }
      );
    }

    const forceDownload = req.nextUrl.searchParams.get("download") === "1";
    const disposition = buildContentDisposition(
      attachment.kind,
      attachment.originalName,
      forceDownload
    );

    return new NextResponse(new Uint8Array(fileBytes), {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Disposition": disposition,
        "Content-Length": String(fileBytes.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GET /api/groups/[id]/attachments/[attachmentId] error:", error);
    return NextResponse.json(
      { error: "Failed to load attachment" },
      { status: 500 }
    );
  }
}
