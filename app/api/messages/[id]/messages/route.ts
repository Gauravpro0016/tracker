import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import DirectConversation from "@/models/DirectConversation";
import DirectMessage from "@/models/DirectMessage";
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

function serializeAttachment(conversationId: string, att: any) {
  if (!att?.id) return null;
  const attId = att.id.toString();
  return {
    id: attId,
    kind: att.kind,
    originalName: att.originalName,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    url: `/api/messages/${conversationId}/attachments/${attId}`,
  };
}

function serializeMessage(
  msg: any,
  conversationId: string,
  userMap: Map<string, any>,
  conversationKey: Buffer | null
) {
  const sender = userMap.get(msg.senderId.toString());
  const base = {
    id: msg._id.toString(),
    conversationId: msg.conversationId.toString(),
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
    msg.ciphertext && msg.iv && msg.authTag && msg.ciphertext !== "empty" && conversationKey
      ? decryptGroupMessage(msg.ciphertext, msg.iv, msg.authTag, conversationKey)
      : "";

  return {
    ...base,
    text: decrypted ?? "[Unable to decrypt message]",
    decryptFailed: decrypted === null,
    attachment: serializeAttachment(conversationId, msg.attachment),
  };
}

export async function GET(
  req: NextRequest,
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

    const convo = await DirectConversation.findById(params.id)
      .select("+wrappedKey +keyIv +keyTag participants keyVersion")
      .lean();
    if (!convo) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    const participantIds = (convo.participants || []).map((p: any) => p.toString());
    if (!participantIds.includes(user._id.toString())) {
      return NextResponse.json(
        { error: "Not permitted to read this encrypted conversation" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const afterParam = searchParams.get("after");
    const parsedLimit = parseInt(searchParams.get("limit") || "60", 10);
    const limit = Number.isNaN(parsedLimit)
      ? 60
      : Math.max(1, Math.min(100, parsedLimit));

    const query: any = { conversationId: convo._id };
    if (afterParam) {
      const afterDate = new Date(afterParam);
      if (!Number.isNaN(afterDate.getTime())) {
        query.createdAt = { $gt: afterDate };
      }
    }

    const docs = await DirectMessage.find(query)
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

    let conversationKey: Buffer | null = null;
    try {
      conversationKey = unwrapGroupKey(convo.wrappedKey, convo.keyIv, convo.keyTag);
    } catch (keyErr) {
      console.error("Failed to unwrap DM encryption key:", keyErr);
    }

    const messages = ordered.map((m) =>
      serializeMessage(m, params.id, userMap, conversationKey)
    );

    return NextResponse.json(
      { messages, encryption: "AES-256-GCM" },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/messages/[id]/messages error:", error);
    return NextResponse.json({ error: "Failed to load messages" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "dm:msg",
      limit: 40,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    if (!isValidObjectId(params.id)) {
      return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
    }

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const convo = await DirectConversation.findById(params.id).select(
      "+wrappedKey +keyIv +keyTag participants keyVersion"
    );
    if (!convo) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    const participantIds = (convo.participants || []).map((p: any) => p.toString());
    if (!participantIds.includes(user._id.toString())) {
      return NextResponse.json(
        { error: "Not permitted to send messages in this conversation" },
        { status: 403 }
      );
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

    const conversationKey = unwrapGroupKey(
      convo.wrappedKey,
      convo.keyIv,
      convo.keyTag
    );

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
        scope: "dm",
      });

      const savedAttachment = await ChatAttachment.create({
        scope: "dm",
        scopeId: convo._id,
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
      ? encryptGroupMessage(text, conversationKey)
      : { ciphertext: "empty", iv: "empty", authTag: "empty" };

    const createdDoc = await DirectMessage.create({
      conversationId: convo._id,
      senderId: user._id,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      e2ee: false,
      keyVersion: convo.keyVersion || 1,
      replyToId,
      attachment: attachmentMeta,
    });

    await DirectConversation.findByIdAndUpdate(convo._id, {
      $set: {
        lastMessageAt: createdDoc.createdAt,
        lastMessageE2EE: false,
        updatedAt: new Date(),
      },
    });

    return NextResponse.json(
      {
        message: {
          id: createdDoc._id.toString(),
          conversationId: convo._id.toString(),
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
    console.error("POST /api/messages/[id]/messages error:", error);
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
      return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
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
    const [convo, msg] = await Promise.all([
      DirectConversation.findById(params.id).lean(),
      DirectMessage.findOne({ _id: messageId, conversationId: params.id }),
    ]);

    if (!convo || !msg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const participantIds = (convo.participants || []).map((p: any) => p.toString());
    if (!participantIds.includes(user._id.toString())) {
      return NextResponse.json({ error: "Not permitted" }, { status: 403 });
    }

    if (msg.senderId.toString() !== user._id.toString()) {
      return NextResponse.json(
        { error: "You can only delete your own messages" },
        { status: 403 }
      );
    }

    if (msg.attachment?.id) {
      const removed = await ChatAttachment.findOneAndDelete({
        _id: msg.attachment.id,
        scope: "dm",
        scopeId: msg.conversationId,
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
    console.error("DELETE /api/messages/[id]/messages error:", error);
    return NextResponse.json(
      { error: "Failed to delete message" },
      { status: 500 }
    );
  }
}
