
import mongoose, { Schema, Document } from "mongoose";

export interface IAlertHistory {
  _id?: mongoose.Types.ObjectId;
  triggeredPrice: number;
  triggeredAt: Date;
}

export interface IAlert extends Document {
  userId: mongoose.Types.ObjectId;
  symbol: string;
  condition: "above" | "below";
  targetPrice: number;
  isEnabled: boolean;
  isCurrentlyTriggered: boolean;
  history: IAlertHistory[];
  createdAt: Date;
  updatedAt: Date;
}

const alertHistorySchema = new Schema<IAlertHistory>({
  triggeredPrice: {
    type: Number,
    required: true,
  },
  triggeredAt: {
    type: Date,
    default: Date.now,
  },
});

const alertSchema = new Schema<IAlert>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z0-9]{5,20}$/,
    },

    condition: {
      type: String,
      enum: ["above", "below"],
      required: true,
    },

    targetPrice: {
      type: Number,
      required: true,
      min: [0.00000001, "Target price must be greater than zero."],
    },

    isEnabled: {
      type: Boolean,
      default: true,
    },

    isCurrentlyTriggered: {
      type: Boolean,
      default: false,
    },

    history: {
      type: [alertHistorySchema],
      default: [],
    },
  },
  { timestamps: true }
);

alertSchema.index({ symbol: 1, isEnabled: 1 });

const Alert = mongoose.model<IAlert>("Alert", alertSchema);

export default Alert;
