import mongoose, { Schema, Document, Model } from "mongoose";

export interface IDirectMessage extends Document {
  conversationId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  // Always stored encrypted (never plaintext) using AES-256-GCM
  ciphertext: string;
  iv: string;
  authTag: string;
  // Present only for client-side passphrase E2EE messages (PBKDF2 salt)
  salt?: string;
  // true = client-side browser E2EE (server cannot decrypt); false = per-conversation server AES-256-GCM
  e2ee: boolean;
  keyVersion: number;
  replyToId?: mongoose.Types.ObjectId | null;
  attachment?: {
    id: mongoose.Types.ObjectId;
    kind: "image" | "file";
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const DirectMessageSchema = new Schema<IDirectMessage>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "DirectConversation",
      required: true,
      index: true,
    },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    ciphertext: { type: String, required: true },
    iv: { type: String, required: true },
    authTag: { type: String, required: true },
    salt: { type: String, default: "" },
    e2ee: { type: Boolean, default: false },
    keyVersion: { type: Number, default: 1 },
    replyToId: { type: Schema.Types.ObjectId, ref: "DirectMessage", default: null },
    attachment: {
      type: {
        id: { type: Schema.Types.ObjectId, ref: "ChatAttachment", required: true },
        kind: { type: String, enum: ["image", "file"], required: true },
        originalName: { type: String, required: true },
        mimeType: { type: String, required: true },
        sizeBytes: { type: Number, required: true },
      },
      default: null,
    },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

DirectMessageSchema.index({ conversationId: 1, createdAt: -1 });

export const DirectMessage: Model<IDirectMessage> =
  mongoose.models.DirectMessage ||
  mongoose.model<IDirectMessage>("DirectMessage", DirectMessageSchema);
export default DirectMessage;
