import mongoose, { Schema, Document, Model } from "mongoose";

export interface IFlashcard extends Document {
  userId: mongoose.Types.ObjectId;
  deck: string;
  front: string;
  back: string;
  intervalDays: number;
  easeFactor: number;
  reviews: number;
  nextReviewAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const FlashcardSchema = new Schema<IFlashcard>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    deck: { type: String, default: "General", trim: true, maxlength: 60, index: true },
    front: { type: String, required: true, trim: true, maxlength: 500 },
    back: { type: String, required: true, trim: true, maxlength: 1200 },
    intervalDays: { type: Number, default: 0 },
    easeFactor: { type: Number, default: 2.5 },
    reviews: { type: Number, default: 0 },
    nextReviewAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true }
);

FlashcardSchema.index({ userId: 1, nextReviewAt: 1 });

if (mongoose.models.Flashcard) {
  delete (mongoose.models as any).Flashcard;
}

export const Flashcard: Model<IFlashcard> = mongoose.model<IFlashcard>(
  "Flashcard",
  FlashcardSchema
);
export default Flashcard;
