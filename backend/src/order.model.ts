import mongoose from "mongoose";

export const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED"
] as const;

export type OrderStatus =
  typeof ORDER_STATUSES[number];

// Store ordered food details
const orderItemSchema = new mongoose.Schema(
  {
    dishId: {
      type: String,
      required: true
    },

    name: {
      type: String,
      required: true
    },

    price: {
      type: Number,
      required: true,
      min: 0
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
      validate: Number.isInteger
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0
    },

    vegType: {
      type: String,
      enum: ["veg", "egg", "nonveg"],
      required: true
    },

    allergens: {
      type: [String],
      default: []
    }
  },
  { _id: false }
);

// Store order tracking history
const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true
    },

    timestamp: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

// Main order schema
const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    confirmationIdHash: {
      type: String,
      required: true,
      unique: true,
      select: false
    },

    restaurantId: {
      type: String,
      required: true
    },

    restaurantName: {
      type: String,
      required: true
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) =>
          items.length > 0,
        message: "Order cannot be empty"
      }
    },

    totalItems: {
      type: Number,
      required: true,
      min: 1
    },

    totalPrice: {
      type: Number,
      required: true,
      min: 0
    },

    deliveryAddress: {
      type: String,
      required: true
    },

    city: {
      type: String,
      required: true
    },

    etaMinutes: {
      type: Number,
      required: true,
      min: 0
    },

    estimatedDeliveryAt: {
      type: Date,
      required: true
    },

    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "PLACED",
      index: true
    },

    statusHistory: {
      type: [statusHistorySchema],
      default: []
    },

    cancellationReason: {
      type: String,
      default: null
    },

    cancelledAt: {
      type: Date,
      default: null
    },

    deliveredAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    optimisticConcurrency: true
  }
);

// Faster user order history retrieval
orderSchema.index({
  userId: 1,
  createdAt: -1
});

export const Order = mongoose.model(
  "Order",
  orderSchema
);