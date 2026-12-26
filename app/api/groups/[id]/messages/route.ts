import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudyGroup from "@/models/StudyGroup";
import GroupMember from "@/models/GroupMember";
import GroupMessage from "@/models/GroupMessage";
import ChatAttachment from "@/models/ChatAttachment";
import User from "@/models/User";
import { isValidObjectId } from "@/lib/security";
import {
  unwrapGroupKey,
  encryptGroupMessage,
  decryptGroupMessage,
} from "@/lib/group-crypto";
import {
  MAX_CHAT_ATTACHMENT_BYTES,
  sanitizeAttachmentFilename,
  resolveAttachmentMime,
  verifyImageMagicBytes,
} from "@/lib/chat-attachments";
import {
  refreshGoogleDriveAccessToken,
  uploadChatFileToGoogleDrive,
  deleteGoogleDriveFile,
} from "@/lib/google-drive-backup";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_MESSAGE_LENGTH = 2000;

function serializeAttachment(groupId: string, att: any) {
  if (!att?.id) return null;
  const attId = att.id.toString();
  return {
    id: attId,
    kind: att.kind,
    originalName: att.originalName,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    url: `/api/groups/${groupId}/attachments/${attId}`,
  };
}

function serializeMessage(
  msg: any,
  groupId: string,
  userMap: Map<string, any>,
  groupKey: Buffer | null
) {
  const sender = userMap.get(msg.senderId.toString());
  const base = {
    id: msg._id.toString(),
    groupId: msg.groupId.toString(),
    senderId: msg.senderId.toString(),
    sender: {
      name: sender?.name || "Focus Scholar",
      username: sender?.username || "scholar",
      avatar: sender?.avatar || "",
    },
    keyVersion: msg.keyVersion || 1,
    replyToId: msg.replyToId ? msg.replyToId.toString() : null,
    deleted: Boolean(msg.deletedAt),
    createdAt: msg.createdAt,
  };

  if (msg.deletedAt) {
    return { ...base, text: "", attachment: null };
  }

  if (msg.e2ee) {
    return {
      ...base,
      text: "[Legacy encrypted message]",
      legacyLocked: true,
      attachment: null,
    };
  }

  const decrypted =
    msg.ciphertext && msg.iv && msg.authTag && msg.ciphertext !== "empty" && groupKey
      ? decryptGroupMessage(msg.ciphertext, msg.iv, msg.authTag, groupKey)
      : "";

  return {
    ...base,
    text: decrypted ?? "[Unable to decrypt message]",
    decryptFailed: decrypted === null,
    attachment: serializeAttachment(groupId, msg.attachment),
  };
}

export async function GET(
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

    await connectToDatabase();

    const membership = await GroupMember.findOne({ groupId: params.id, userId: user._id }).lean();
    if (!membership) {
      return NextResponse.json(
        { error: "Join this study group to read encrypted messages" },
        { status: 403 }
      );
    }

    const group = await StudyGroup.findById(params.id)
      .select("+wrappedGroupKey +keyIv +keyTag keyVersion")
      .lean();
    if (!group) {
      return NextResponse.json({ error: "Study group not found" }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const afterParam = searchParams.get("after");
    const parsedLimit = parseInt(searchParams.get("limit") || "60", 10);
    const limit = Number.isNaN(parsedLimit)
      ? 60
      : Math.max(1, Math.min(100, parsedLimit));

    const query: any = { groupId: group._id };
    if (afterParam) {
      const afterDate = new Date(afterParam);
      if (!Number.isNaN(afterDate.getTime())) {
        query.createdAt = { $gt: afterDate };
      }
    }

    const docs = await GroupMessage.find(query)
      .sort({ createdAt: afterParam ? 1 : -1 })
      .limit(limit)
      .lean();

    const ordered = afterParam ? docs : docs.reverse();

    const senderIds = Array.from(new Set(ordered.map((m) => m.senderId.toString())));
    const users =
      senderIds.length > 0
        ? await User.find(
            { _id: { $in: senderIds } },
            { name: 1, username: 1, avatar: 1 }
          ).lean()
        : [];
    const userMap = new Map(users.map((u: any) => [u._id.toString(), u]));

    let groupKey: Buffer | null = null;
    try {
      groupKey = unwrapGroupKey(group.wrappedGroupKey, group.keyIv, group.keyTag);
    } catch (keyErr) {
      console.error("Failed to unwrap group encryption key:", keyErr);
    }

    const messages = ordered.map((m) =>
      serializeMessage(m, params.id, userMap, groupKey)
    );

    return NextResponse.json(
      { messages, encryption: "AES-256-GCM" },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/groups/[id]/messages error:", error);
    return NextResponse.json({ error: "Failed to load messages" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "groups:msg",
      limit: 30,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    if (!isValidObjectId(params.id)) {
      return NextResponse.json({ error: "Invalid group ID" }, { status: 400 });
    }

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const membership = await GroupMember.findOne({ groupId: params.id, userId: user._id }).lean();
    if (!membership) {
      return NextResponse.json(
        { error: "Join this study group to send messages" },
        { status: 403 }
      );
    }

    const group = await StudyGroup.findById(params.id).select(
      "+wrappedGroupKey +keyIv +keyTag keyVersion"
    );
    if (!group) {
      return NextResponse.json({ error: "Study group not found" }, { status: 404 });
    }

    const contentType = req.headers.get("content-type") || "";
    let text = "";
    let replyToId: string | null = null;
    let uploadedFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawText = formData.get("text");
      const rawReply = formData.get("replyToId");
      text = typeof rawText === "string" ? rawText.trim() : "";
      replyToId =
        typeof rawReply === "string" && isValidObjectId(rawReply) ? rawReply : null;
      const candidate = formData.get("file");
      if (candidate instanceof File && candidate.size > 0) {
        uploadedFile = candidate;
      }
    } else {
      const body = await req.json().catch(() => ({}));
      text = typeof body?.text === "string" ? body.text.trim() : "";
      replyToId =
        typeof body?.replyToId === "string" && isValidObjectId(body.replyToId)
          ? body.replyToId
          : null;
    }

    if (!text && !uploadedFile) {
      return NextResponse.json(
        { error: "Write a message or attach a file/image" },
        { status: 400 }
      );
    }
    if (text.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json(
        { error: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters` },
        { status: 400 }
      );
    }

    const groupKey = unwrapGroupKey(group.wrappedGroupKey, group.keyIv, group.keyTag);

    let attachmentMeta: {
      id: any;
      kind: "image" | "file";
      originalName: string;
      mimeType: string;
      sizeBytes: number;
    } | null = null;

    if (uploadedFile) {
      if (uploadedFile.size > MAX_CHAT_ATTACHMENT_BYTES) {
        return NextResponse.json(
          { error: "File exceeds the 3 MB upload limit" },
          { status: 413 }
        );
      }

      const safeName = sanitizeAttachmentFilename(uploadedFile.name || "attachment");
      const mimeInfo = resolveAttachmentMime(uploadedFile.type || "", safeName);
      if (!mimeInfo) {
        return NextResponse.json(
          {
            error:
              "Unsupported file type. Allowed: JPG, PNG, WEBP, GIF, PDF, Office docs, TXT, CSV, MD, JSON, ZIP.",
          },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await uploadedFile.arrayBuffer());
      if (mimeInfo.kind === "image" && !verifyImageMagicBytes(buffer, mimeInfo.mimeType)) {
        return NextResponse.json(
          { error: "Invalid or corrupted image file" },
          { status: 400 }
        );
      }

      // Files & images are stored on the sender's connected Google Drive only
      let accessToken = "";
      try {
        const refreshed = await refreshGoogleDriveAccessToken(user._id.toString());
        accessToken = refreshed.accessToken;
      } catch {
        return NextResponse.json(
          {
            error:
              "Connect Google Drive in Profile → Google Backup to send files and images.",
          },
          { status: 403 }
        );
      }

      const uploaded = await uploadChatFileToGoogleDrive({
        accessToken,
        buffer,
        fileName: safeName,
        mimeType: mimeInfo.mimeType,
        scope: "group",
      });

      const savedAttachment = await ChatAttachment.create({
        scope: "group",
        scopeId: group._id,
        uploaderId: user._id,
        kind: mimeInfo.kind,
        originalName: safeName,
        mimeType: mimeInfo.mimeType,
        sizeBytes: uploaded.sizeBytes,
        storage: "drive",
        driveFileId: uploaded.id,
      });

      attachmentMeta = {
        id: savedAttachment._id,
        kind: mimeInfo.kind,
        originalName: safeName,
        mimeType: mimeInfo.mimeType,
        sizeBytes: uploaded.sizeBytes,
      };
    }

    const encrypted = text
      ? encryptGroupMessage(text, groupKey)
      : { ciphertext: "empty", iv: "empty", authTag: "empty" };

    const createdDoc = await GroupMessage.create({
      groupId: group._id,
      senderId: user._id,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      e2ee: false,
      keyVersion: group.keyVersion || 1,
      replyToId,
      attachment: attachmentMeta,
    });

    await StudyGroup.findByIdAndUpdate(group._id, { $set: { updatedAt: new Date() } });

    return NextResponse.json(
      {
        message: {
          id: createdDoc._id.toString(),
          groupId: group._id.toString(),
          senderId: user._id.toString(),
          sender: {
            name: user.name,
            username: user.username,
            avatar: user.avatar || "",
          },
          keyVersion: createdDoc.keyVersion,
          replyToId: createdDoc.replyToId ? createdDoc.replyToId.toString() : null,
          deleted: false,
          createdAt: createdDoc.createdAt,
          text,
          attachment: serializeAttachment(params.id, attachmentMeta),
        },
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("POST /api/groups/[id]/messages error:", error);
    return NextResponse.json(
      { error: "Failed to send encrypted message" },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
    const messageId = searchParams.get("messageId");
    if (!messageId || !isValidObjectId(messageId)) {
      return NextResponse.json({ error: "Invalid message ID" }, { status: 400 });
    }

    await connectToDatabase();
    const [membership, msg] = await Promise.all([
      GroupMember.findOne({ groupId: params.id, userId: user._id }).lean(),
      GroupMessage.findOne({ _id: messageId, groupId: params.id }),
    ]);

    if (!membership || !msg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const canDelete =
      msg.senderId.toString() === user._id.toString() ||
      membership.role === "owner" ||
      membership.role === "admin";
    if (!canDelete) {
      return NextResponse.json(
        { error: "Not permitted to delete this message" },
        { status: 403 }
      );
    }

    if (msg.attachment?.id) {
      const removed = await ChatAttachment.findOneAndDelete({
        _id: msg.attachment.id,
        scope: "group",
        scopeId: msg.groupId,
      }).lean();
      if (removed?.driveFileId && removed?.uploaderId) {
        try {
          const { accessToken } = await refreshGoogleDriveAccessToken(
            removed.uploaderId.toString()
          );
          await deleteGoogleDriveFile(accessToken, removed.driveFileId);
        } catch {
          // ignore if uploader disconnected Drive
        }
      }
    }

    msg.ciphertext = "deleted";
    msg.iv = "deleted";
    msg.authTag = "deleted";
    msg.salt = "";
    msg.attachment = null;
    msg.deletedAt = new Date();
    await msg.save();

    return NextResponse.json({ success: true, messageId });
  } catch (error: any) {
    console.error("DELETE /api/groups/[id]/messages error:", error);
    return NextResponse.json({ error: "Failed to delete message" }, { status: 500 });
  }
}
