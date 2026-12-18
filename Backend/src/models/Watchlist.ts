
import mongoose, { Schema, Document } from "mongoose";

export interface IWatchlist extends Document {
  userId: mongoose.Types.ObjectId;
  symbols: string[];
  createdAt: Date;
  updatedAt: Date;
}

const watchlistSchema = new Schema<IWatchlist>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    symbols: {
      type: [String],
      default: [],
      set: (symbols: string[]) =>
        symbols.map((symbol) => symbol.trim().toUpperCase()),
      validate: {
        validator: (symbols: string[]) =>
          Array.isArray(symbols) &&
          symbols.every((symbol) => /^[A-Z0-9]{5,20}$/.test(symbol)) &&
          new Set(symbols).size === symbols.length,
        message: "Invalid or duplicate cryptocurrency symbols.",
      },
    },
  },
  {
    timestamps: true,
  }
);

const Watchlist = mongoose.model<IWatchlist>(
  "Watchlist",
  watchlistSchema
);

export default Watchlist;
