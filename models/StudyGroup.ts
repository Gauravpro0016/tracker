import mongoose, { Schema, Document, Model } from "mongoose";

export const GROUP_SUBJECTS = [
  "General",
  "Deep Work",
  "Exams",
  "Coding",
  "Mathematics",
  "Science",
  "Reading",
  "Languages",
  "Design",
] as const;

export interface IStudyGroup extends Document {
  name: string;
  description: string;
  subject: string;
  visibility: "public" | "private";
  inviteCode: string;
  ownerId: mongoose.Types.ObjectId;
  maxMembers: number;
  goalHoursPerWeek: number;
  pinnedNotice: string;
  memberCount: number;
  wrappedGroupKey: string;
  keyIv: string;
  keyTag: string;
  keyVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const StudyGroupSchema = new Schema<IStudyGroup>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: "", trim: true, maxlength: 400 },
    subject: { type: String, default: "General", trim: true, maxlength: 40 },
    visibility: { type: String, enum: ["public", "private"], default: "public" },
    inviteCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    maxMembers: { type: Number, default: 50, min: 2, max: 100 },
    goalHoursPerWeek: { type: Number, default: 10, min: 1, max: 100 },
    pinnedNotice: { type: String, default: "", trim: true, maxlength: 300 },
    memberCount: { type: Number, default: 1, min: 1 },
    // Per-group 256-bit key envelope-encrypted with server master key (never exposed to clients)
    wrappedGroupKey: { type: String, required: true, select: false },
    keyIv: { type: String, required: true, select: false },
    keyTag: { type: String, required: true, select: false },
    keyVersion: { type: Number, default: 1 },
  },
  { timestamps: true }
);

StudyGroupSchema.index({ visibility: 1, subject: 1, updatedAt: -1 });
StudyGroupSchema.index({ updatedAt: -1 });

export const StudyGroup: Model<IStudyGroup> =
  mongoose.models.StudyGroup ||
  mongoose.model<IStudyGroup>("StudyGroup", StudyGroupSchema);
export default StudyGroup;
