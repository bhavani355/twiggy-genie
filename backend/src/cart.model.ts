import mongoose from "mongoose";

const cartItemSchema = new mongoose.Schema(
  {
    dishId: {
      type: String,
      required: true,
      match: /^D\d{4}$/
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
      validate: {
        validator: Number.isInteger,
        message: "Quantity must be an integer"
      }
    }
  },
  {
    _id: false
  }
);

const cartSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    restaurantId: {
      type: String,
      default: null,
      match: /^R\d{3}$/
    },

    items: {
      type: [cartItemSchema],
      default: []
    },

    revision: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true,
    optimisticConcurrency: true
  }
);

export const Cart = mongoose.model(
  "Cart",
  cartSchema
);