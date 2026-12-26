import mongoose, { Schema, Document, Model } from "mongoose";

export interface IChatAttachment extends Document {
  scope: "group" | "dm";
  scopeId: mongoose.Types.ObjectId;
  uploaderId: mongoose.Types.ObjectId;
  kind: "image" | "file";
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  // Stored privately in the sender's connected Google Drive (drive.file scope)
  storage: "drive";
  driveFileId: string;
  createdAt: Date;
  updatedAt: Date;
}

const ChatAttachmentSchema = new Schema<IChatAttachment>(
  {
    scope: { type: String, enum: ["group", "dm"], required: true, index: true },
    scopeId: { type: Schema.Types.ObjectId, required: true, index: true },
    uploaderId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    kind: { type: String, enum: ["image", "file"], required: true },
    originalName: { type: String, required: true, trim: true, maxlength: 140 },
    mimeType: { type: String, required: true, trim: true, maxlength: 120 },
    sizeBytes: { type: Number, required: true, min: 1 },
    storage: { type: String, enum: ["drive"], default: "drive" },
    driveFileId: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

ChatAttachmentSchema.index({ scope: 1, scopeId: 1 });

export const ChatAttachment: Model<IChatAttachment> =
  mongoose.models.ChatAttachment ||
  mongoose.model<IChatAttachment>("ChatAttachment", ChatAttachmentSchema);
export default ChatAttachment;

