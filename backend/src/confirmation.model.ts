import mongoose from "mongoose";

const confirmationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    confirmationIdHash: {
      type: String,
      required: true,
      unique: true
    },

    cartRevision: {
      type: Number,
      required: true,
      min: 0
    },

    cartSnapshotHash: {
      type: String,
      required: true
    },

    restaurantId: {
      type: String,
      required: true
    },

    totalPrice: {
      type: Number,
      required: true,
      min: 0
    },

    exceedsBudget: {
      type: Boolean,
      required: true
    },

    requiresExtraConfirmation: {
      type: Boolean,
      required: true
    },

    budgetApproved: {
      type: Boolean,
      default: false
    },

    extraConfirmed: {
      type: Boolean,
      default: false
    },

    status: {
      type: String,
      enum: [
        "PENDING",
        "AWAITING_EXTRA_CONFIRMATION",
        "USED",
        "INVALIDATED"
      ],
      default: "PENDING"
    },

    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 5 * 60 * 1000)
    },

    usedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    optimisticConcurrency: true
  }
);

// Automatically remove expired confirmations
confirmationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

export const Confirmation = mongoose.model(
  "Confirmation",
  confirmationSchema
);