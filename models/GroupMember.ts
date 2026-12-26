import mongoose, { Schema, Document, Model } from "mongoose";

export interface IGroupMember extends Document {
  groupId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: "owner" | "admin" | "member";
  joinedAt: Date;
  focusStatus: "studying" | "break" | "idle";
  activeTask: string;
  activeStartedAt: Date | null;
  lastHeartbeatAt: Date;
}

const GroupMemberSchema = new Schema<IGroupMember>({
  groupId: { type: Schema.Types.ObjectId, ref: "StudyGroup", required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  role: { type: String, enum: ["owner", "admin", "member"], default: "member" },
  joinedAt: { type: Date, default: Date.now },
  focusStatus: { type: String, enum: ["studying", "break", "idle"], default: "idle" },
  activeTask: { type: String, default: "", trim: true, maxlength: 120 },
  activeStartedAt: { type: Date, default: null },
  lastHeartbeatAt: { type: Date, default: Date.now },
});

GroupMemberSchema.index({ groupId: 1, userId: 1 }, { unique: true });
GroupMemberSchema.index({ userId: 1, joinedAt: -1 });
GroupMemberSchema.index({ groupId: 1, lastHeartbeatAt: -1 });

export const GroupMember: Model<IGroupMember> =
  mongoose.models.GroupMember ||
  mongoose.model<IGroupMember>("GroupMember", GroupMemberSchema);
export default GroupMember;
