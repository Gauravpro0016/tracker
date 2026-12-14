import mongoose, { Schema, Document, Model } from "mongoose";

export type RemoteCommandType =
  | "pause_timer"
  | "resume_timer"
  | "start_timer"
  | "reset_timer"
  | "play_music"
  | "pause_music"
  | "next_track"
  | "prev_track";

export interface IRemoteCommand extends Document {
  userId: mongoose.Types.ObjectId;
  command: RemoteCommandType;
  payload?: {
    query?: string;
    service?: "spotify" | "any";
    durationMinutes?: number;
  };
  status: "pending" | "executed";
  source: "alexa_skill" | "alexa_voice";
  createdAt: Date;
  updatedAt: Date;
}

const RemoteCommandSchema = new Schema<IRemoteCommand>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    command: {
      type: String,
      enum: [
        "pause_timer",
        "resume_timer",
        "start_timer",
        "reset_timer",
        "play_music",
        "pause_music",
        "next_track",
        "prev_track",
      ],
      required: true,
    },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ["pending", "executed"],
      default: "pending",
      index: true,
    },
    source: {
      type: String,
      enum: ["alexa_skill", "alexa_voice"],
      default: "alexa_skill",
    },
  },
  { timestamps: true }
);

// Automatically expire remote commands after 1 hour
RemoteCommandSchema.index({ createdAt: 1 }, { expireAfterSeconds: 3600 });

if (mongoose.models.RemoteCommand) {
  delete (mongoose.models as any).RemoteCommand;
}

export const RemoteCommand: Model<IRemoteCommand> = mongoose.model<IRemoteCommand>(
  "RemoteCommand",
  RemoteCommandSchema
);

export default RemoteCommand;
