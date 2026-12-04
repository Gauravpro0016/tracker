import mongoose, { Schema, Document, Model } from "mongoose";

export type CreditTransactionType =
  | "starter"
  | "onboarding"
  | "achievement"
  | "referral"
  | "usage"
  | "bonus";

export interface ICreditTransaction extends Document {
  userId: mongoose.Types.ObjectId;
  amount: number;
  type: CreditTransactionType;
  reason: string;
  meta?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const CreditTransactionSchema = new Schema<ICreditTransaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    amount: { type: Number, required: true },
    type: {
      type: String,
      enum: ["starter", "onboarding", "achievement", "referral", "usage", "bonus"],
      required: true,
    },
    reason: { type: String, required: true, trim: true },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

if (mongoose.models.CreditTransaction) {
  delete (mongoose.models as any).CreditTransaction;
}

export const CreditTransaction: Model<ICreditTransaction> = mongoose.model<ICreditTransaction>(
  "CreditTransaction",
  CreditTransactionSchema
);

export default CreditTransaction;
