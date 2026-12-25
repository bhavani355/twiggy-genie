import mongoose from "mongoose";
import { randomUUID, randomBytes } from "node:crypto";

import { Order } from "../order.model.js";
import { Cart } from "../cart.model.js";
import { Confirmation } from "../confirmation.model.js";

import { CartError } from "./cart.service.js";

import {
  validateConfirmation,
  hashConfirmationId
} from "./confirmation.service.js";

// Automatically associate database operations
// with the current Mongoose transaction
mongoose.set("transactionAsyncLocalStorage", true);

interface PlaceOrderInput {
  confirmationId: string;
  confirmed: boolean;
  budgetApproved?: boolean;
  extraConfirmed?: boolean;
}

export async function placeOrder(
  userId: string,
  input: PlaceOrderInput
) {
  if (input.confirmed !== true) {
    throw new CartError(
      400,
      "Explicit order confirmation is required"
    );
  }

  return mongoose.connection.transaction(async () => {

    const { confirmation, cart, user } =
      await validateConfirmation(
        userId,
        input.confirmationId
      );

    // Budget approval verification
    if (
      confirmation.exceedsBudget &&
      !confirmation.budgetApproved &&
      input.budgetApproved !== true
    ) {
      throw new CartError(
        409,
        "Order exceeds your budget. Approval required."
      );
    }

    // First confirmation for high-value orders
    if (
      confirmation.requiresExtraConfirmation &&
      confirmation.status === "PENDING"
    ) {
      const newConfirmationId =
        randomBytes(32).toString("hex");

      const updated = await Confirmation.findOneAndUpdate(
        {
          _id: confirmation._id,
          userId,
          status: "PENDING",
          confirmationIdHash:
            hashConfirmationId(input.confirmationId),
          expiresAt: { $gt: new Date() }
        },
        {
          $set: {
            status: "AWAITING_EXTRA_CONFIRMATION",
            confirmationIdHash:
              hashConfirmationId(newConfirmationId),
            budgetApproved:
              confirmation.exceedsBudget &&
              input.budgetApproved === true
          }
        },
        { new: true }
      );

      if (!updated) {
        throw new CartError(
          409,
          "Confirmation is no longer valid"
        );
      }

      return {
        success: false,
        requiresExtraConfirmation: true,
        confirmationId: newConfirmationId,
        totalPrice: cart.totalPrice,
        expiresAt: updated.expiresAt,
        message:
          `Your order total is ₹${cart.totalPrice}. ` +
          "Please confirm again to place this order."
      };
    }

    // Second confirmation verification
    if (
      confirmation.requiresExtraConfirmation &&
      (
        confirmation.status !==
          "AWAITING_EXTRA_CONFIRMATION" ||
        input.extraConfirmed !== true
      )
    ) {
      throw new CartError(
        409,
        "Additional confirmation is required"
      );
    }

    // Consume the confirmation exactly once
    const consumed = await Confirmation.findOneAndUpdate(
      {
        _id: confirmation._id,
        userId,
        confirmationIdHash:
          hashConfirmationId(input.confirmationId),
        status: confirmation.status,
        expiresAt: { $gt: new Date() }
      },
      {
        $set: {
          status: "USED",
          usedAt: new Date(),
          budgetApproved:
            confirmation.budgetApproved ||
            input.budgetApproved === true,
          extraConfirmed:
            confirmation.requiresExtraConfirmation &&
            input.extraConfirmed === true
        }
      },
      { new: true }
    );

    if (!consumed) {
      throw new CartError(
        409,
        "Confirmation expired or already used"
      );
    }

    // Generate a unique order ID
    const orderId =
      "TWG-" + randomUUID().toUpperCase();

    const estimatedDeliveryAt = new Date(
      Date.now() + cart.etaMinutes * 60 * 1000
    );

    // Create order
    const order = await Order.create({
      orderId,
      userId,
      confirmationIdHash:
        hashConfirmationId(input.confirmationId),

      restaurantId: cart.restaurantId,
      restaurantName: cart.restaurantName,

      items: cart.items,

      totalItems: cart.totalItems,
      totalPrice: cart.totalPrice,

      deliveryAddress: user.address || user.city,
      city: user.city,

      etaMinutes: cart.etaMinutes,
      estimatedDeliveryAt,

      status: "PLACED",

      statusHistory: [
        {
          status: "PLACED",
          timestamp: new Date()
        }
      ]
    });

    // Clear the cart only if its revision matches
    const clearedCart = await Cart.findOneAndUpdate(
      {
        userId,
        revision: confirmation.cartRevision
      },
      {
        $set: {
          items: [],
          restaurantId: null
        },
        $inc: {
          revision: 1,
          __v: 1
        }
      },
      { new: true }
    );

    if (!clearedCart) {
      throw new CartError(
        409,
        "Cart changed during checkout. Please retry."
      );
    }

    return {
      success: true,
      message: "Order placed successfully",
      orderId: order.orderId,
      restaurantName: order.restaurantName,
      items: order.items,
      totalItems: order.totalItems,
      totalPrice: order.totalPrice,
      status: order.status,
      etaMinutes: order.etaMinutes,
      estimatedDeliveryAt: order.estimatedDeliveryAt,
      requiresExtraConfirmation: false
    };
  });
}