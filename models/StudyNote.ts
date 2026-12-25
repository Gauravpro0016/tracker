import mongoose, { Schema, Document, Model } from "mongoose";

export type NoteBlockType =
  | "h1"
  | "h2"
  | "p"
  | "todo"
  | "bullet"
  | "toggle"
  | "callout"
  | "code"
  | "quote"
  | "divider";

export interface INoteBlock {
  id: string;
  type: NoteBlockType;
  content: string;
  details?: string;
  checked?: boolean;
}

export interface IStudyNote extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  icon: string;
  subject: string;
  pinned: boolean;
  blocks: INoteBlock[];
  createdAt: Date;
  updatedAt: Date;
}

const NoteBlockSchema = new Schema<INoteBlock>(
  {
    id: { type: String, required: true },
    type: {
      type: String,
      enum: ["h1", "h2", "p", "todo", "bullet", "toggle", "callout", "code", "quote", "divider"],
      default: "p",
    },
    content: { type: String, default: "" },
    details: { type: String, default: "" },
    checked: { type: Boolean, default: false },
  },
  { _id: false }
);

const StudyNoteSchema = new Schema<IStudyNote>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, default: "Untitled Note", trim: true, maxlength: 160 },
    icon: { type: String, default: "📝" },
    subject: { type: String, default: "General", trim: true, maxlength: 60 },
    pinned: { type: Boolean, default: false },
    blocks: { type: [NoteBlockSchema], default: [] },
  },
  { timestamps: true }
);

StudyNoteSchema.index({ userId: 1, pinned: -1, updatedAt: -1 });

if (mongoose.models.StudyNote) {
  delete (mongoose.models as any).StudyNote;
}

export const StudyNote: Model<IStudyNote> = mongoose.model<IStudyNote>(
  "StudyNote",
  StudyNoteSchema
);
export default StudyNote;
