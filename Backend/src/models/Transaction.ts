
import mongoose, { Schema, Document } from "mongoose";

export interface ITransaction extends Document {
  userId: mongoose.Types.ObjectId;
  portfolioId: mongoose.Types.ObjectId;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  transactedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    portfolioId: {
      type: Schema.Types.ObjectId,
      ref: "Portfolio",
      required: true,
    },

    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z0-9]+$/,
    },

    side: {
      type: String,
      enum: ["buy", "sell"],
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: [0.00000001, "Quantity must be greater than zero"],
    },

    price: {
      type: Number,
      required: true,
      min: [0.00000001, "Price must be greater than zero"],
    },

    fee: {
      type: Number,
      default: 0,
      min: [0, "Fee cannot be negative"],
    },

    transactedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Efficient portfolio transaction history
transactionSchema.index({
  userId: 1,
  portfolioId: 1,
  transactedAt: -1,
});

// Efficient filtering by cryptocurrency
transactionSchema.index({
  userId: 1,
  symbol: 1,
});

const Transaction = mongoose.model<ITransaction>(
  "Transaction",
  transactionSchema
);

export default Transaction;
