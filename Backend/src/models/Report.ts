import mongoose, { Schema, type Document } from "mongoose";

export type ReportType =
  | "coin-explanation"
  | "coin-comparison"
  | "daily-summary";

export interface IReport extends Document {
  userId: mongoose.Types.ObjectId;
  reportType: ReportType;
  symbols: string[];
  timeframe: string;
  reportingPeriod?: string;
  indicatorPeriod: number;
  marketDataSnapshot: Record<string, unknown>;
  metricsAndIndicators: unknown;
  aiResponse: string;
  provider: string;
  modelName: string;
  generatedAt: Date;
  warnings: string[];
  createdAt: Date;
  updatedAt: Date;
}

const reportSchema = new Schema<IReport>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    reportType: {
      type: String,
      enum: ["coin-explanation", "coin-comparison", "daily-summary"],
      required: true,
    },
    symbols: {
      type: [String],
      required: true,
      set: (values: string[]) =>
        Array.isArray(values)
          ? Array.from(new Set(values.map((s) => s.trim().toUpperCase())))
          : [],
      validate: {
        validator: (values: string[]) =>
          Array.isArray(values) &&
          values.length > 0 &&
          values.every((s) => /^[A-Z0-9]{5,20}$/.test(s)),
        message: "At least one valid cryptocurrency symbol is required.",
      },
    },
    timeframe: {
      type: String,
      required: true,
      trim: true,
    },
    reportingPeriod: {
      type: String,
      trim: true,
    },
    indicatorPeriod: {
      type: Number,
      default: 14,
      min: 2,
      max: 200,
    },
    marketDataSnapshot: {
      type: Schema.Types.Mixed,
      required: true,
    },
    metricsAndIndicators: {
      type: Schema.Types.Mixed,
      required: true,
    },
    aiResponse: {
      type: String,
      required: true,
      trim: true,
    },
    provider: {
      type: String,
      required: true,
      trim: true,
      default: "groq",
    },
    modelName: {
      type: String,
      required: true,
      trim: true,
    },
    generatedAt: {
      type: Date,
      required: true,
    },
    warnings: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

reportSchema.index({ userId: 1, createdAt: -1 });

const Report = mongoose.model<IReport>("Report", reportSchema);

export default Report;
