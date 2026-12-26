import mongoose, { Schema, Document, Model } from "mongoose";

export interface IDirectConversation extends Document {
  participants: mongoose.Types.ObjectId[];
  // Deterministic sorted pair "idA:idB" with unique index so each user pair shares one thread
  participantKey: string;
  // Per-conversation random 256-bit key envelope-encrypted with server master key
  wrappedKey: string;
  keyIv: string;
  keyTag: string;
  keyVersion: number;
  lastMessageAt?: Date | null;
  lastMessageE2EE: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DirectConversationSchema = new Schema<IDirectConversation>(
  {
    participants: {
      type: [{ type: Schema.Types.ObjectId, ref: "User", required: true }],
      validate: {
        validator: (arr: mongoose.Types.ObjectId[]) => arr.length === 2,
        message: "Direct conversations must have exactly two participants",
      },
      required: true,
    },
    participantKey: { type: String, required: true, unique: true, index: true },
    wrappedKey: { type: String, required: true, select: false },
    keyIv: { type: String, required: true, select: false },
    keyTag: { type: String, required: true, select: false },
    keyVersion: { type: Number, default: 1 },
    lastMessageAt: { type: Date, default: null },
    lastMessageE2EE: { type: Boolean, default: false },
  },
  { timestamps: true }
);

DirectConversationSchema.index({ participants: 1, updatedAt: -1 });

export const DirectConversation: Model<IDirectConversation> =
  mongoose.models.DirectConversation ||
  mongoose.model<IDirectConversation>(
    "DirectConversation",
    DirectConversationSchema
  );
export default DirectConversation;
