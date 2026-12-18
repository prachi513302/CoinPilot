
import mongoose, { Schema, type Document } from "mongoose";

export type PaperTradeSide = "buy" | "sell";

export interface IPaperTrade extends Document {
  userId: mongoose.Types.ObjectId;
  walletId: mongoose.Types.ObjectId;
  symbol: string;
  side: PaperTradeSide;
  quantity: number;
  price: number;
  total: number;
  fee: number;
  realizedPnl: number;
  balanceAfter: number;
  executedAt: Date;
}

const PaperTradeSchema = new Schema<IPaperTrade>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    walletId: {
      type: Schema.Types.ObjectId,
      ref: "PaperWallet",
      required: true,
    },

    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },

    side: {
      type: String,
      enum: ["buy", "sell"],
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    total: {
      type: Number,
      required: true,
      min: 0,
    },

    fee: {
      type: Number,
      default: 0,
      min: 0,
    },

    realizedPnl: {
      type: Number,
      default: 0,
    },

    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },

    executedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

PaperTradeSchema.index({
  userId: 1,
  executedAt: -1,
});

PaperTradeSchema.index({
  walletId: 1,
  symbol: 1,
});

const PaperTrade =
  (mongoose.models.PaperTrade as mongoose.Model<IPaperTrade> | undefined) ||
  mongoose.model<IPaperTrade>(
    "PaperTrade",
    PaperTradeSchema
  );

export default PaperTrade;
