
import mongoose, { Schema, type Document } from "mongoose";

export const INITIAL_PAPER_BALANCE = 10_000;

export interface IPaperPosition {
  symbol: string;
  quantity: number;
  averageBuyPrice: number;
}

export interface IPaperWallet extends Document {
  userId: mongoose.Types.ObjectId;
  balance: number;
  positions: IPaperPosition[];
  createdAt: Date;
  updatedAt: Date;
}

const PaperPositionSchema = new Schema<IPaperPosition>(
  {
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0,
    },

    averageBuyPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    _id: false,
  }
);

const PaperWalletSchema = new Schema<IPaperWallet>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    balance: {
      type: Number,
      required: true,
      default: INITIAL_PAPER_BALANCE,
      min: 0,
    },

    positions: {
      type: [PaperPositionSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const PaperWallet =
  (mongoose.models.PaperWallet as mongoose.Model<IPaperWallet> | undefined) ||
  mongoose.model<IPaperWallet>(
    "PaperWallet",
    PaperWalletSchema
  );

export default PaperWallet;
