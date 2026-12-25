import { randomBytes, createHash } from "node:crypto";

import { Confirmation } from "../confirmation.model.js";
import { User } from "../user.model.js";
import { viewCart, CartError } from "./cart.service.js";

// Generate a random confirmation ID
function generateConfirmationId(): string {
  return randomBytes(32).toString("hex");
}

// Hash the confirmation ID before storing it
export function hashConfirmationId(
  confirmationId: string
): string {
  return createHash("sha256")
    .update(confirmationId)
    .digest("hex");
}

// Create a snapshot of cart and profile details
export async function getCheckoutSnapshot(
  userId: string
) {
  const user = await User.findById(userId).lean();

  if (!user) {
    throw new CartError(404, "User not found");
  }

  const cart = await viewCart(userId);

  if (cart.totalItems === 0 || !cart.restaurantId) {
    throw new CartError(400, "Cannot order an empty cart");
  }

  const snapshot = {
    userId,
    restaurantId: cart.restaurantId,
    revision: cart.revision,
    items: cart.items,
    totalPrice: cart.totalPrice,
    budget: user.budget,
    diet: user.diet,
    allergens: user.allergens,
    city: user.city,
    address: user.address,
    lat: user.lat,
    lng: user.lng
  };

  const snapshotHash = createHash("sha256")
    .update(JSON.stringify(snapshot))
    .digest("hex");

  return {
    cart,
    user,
    snapshotHash
  };
}

// Generate an order preview
export async function previewOrder(userId: string) {
  const { cart, user, snapshotHash } =
    await getCheckoutSnapshot(userId);

  const confirmationId = generateConfirmationId();

  const confirmationIdHash =
    hashConfirmationId(confirmationId);

  // Invalidate previous pending confirmations
  await Confirmation.updateMany(
    {
      userId,
      status: {
        $in: [
          "PENDING",
          "AWAITING_EXTRA_CONFIRMATION"
        ]
      }
    },
    {
      $set: {
        status: "INVALIDATED"
      }
    }
  );

  const expiresAt = new Date(
    Date.now() + 5 * 60 * 1000
  );

  await Confirmation.create({
    userId,
    confirmationIdHash,
    cartRevision: cart.revision,
    cartSnapshotHash: snapshotHash,
    restaurantId: cart.restaurantId,
    totalPrice: cart.totalPrice,
    exceedsBudget: cart.exceedsBudget,
    requiresExtraConfirmation:
      cart.requiresExtraConfirmation,
    budgetApproved: false,
    extraConfirmed: false,
    status: "PENDING",
    expiresAt
  });

  const warnings: string[] = [];

  if (cart.exceedsBudget) {
    warnings.push(
      `Your order exceeds your budget of ₹${user.budget}.`
    );
  }

  if (cart.requiresExtraConfirmation) {
    warnings.push(
      "Orders above ₹2000 require additional confirmation."
    );
  }

  return {
    success: true,
    confirmationId,
    expiresAt,
    restaurantId: cart.restaurantId,
    restaurantName: cart.restaurantName,
    items: cart.items,
    totalItems: cart.totalItems,
    totalPrice: cart.totalPrice,
    budget: user.budget,
    exceedsBudget: cart.exceedsBudget,
    requiresExtraConfirmation:
      cart.requiresExtraConfirmation,
    etaMinutes: cart.etaMinutes,
    deliveryAddress: user.address || user.city,
    warnings,
    message: "Please confirm your order before proceeding."
  };
}

// Validate an existing confirmation
export async function validateConfirmation(
  userId: string,
  confirmationId: string
) {
  if (
    typeof confirmationId !== "string" ||
    !/^[a-f0-9]{64}$/.test(confirmationId)
  ) {
    throw new CartError(
      400,
      "Invalid confirmation ID"
    );
  }

  const confirmationIdHash =
    hashConfirmationId(confirmationId);

  const confirmation = await Confirmation.findOne({
    userId,
    confirmationIdHash,
    status: {
      $in: [
        "PENDING",
        "AWAITING_EXTRA_CONFIRMATION"
      ]
    },
    expiresAt: {
      $gt: new Date()
    }
  });

  if (!confirmation) {
    throw new CartError(
      400,
      "Invalid, expired or previously used confirmation"
    );
  }

  const { cart, user, snapshotHash } =
    await getCheckoutSnapshot(userId);

  if (
    confirmation.cartRevision !== cart.revision ||
    confirmation.cartSnapshotHash !== snapshotHash ||
    confirmation.totalPrice !== cart.totalPrice
  ) {
    await Confirmation.updateOne(
      {
        _id: confirmation._id,
        status: {
          $in: [
            "PENDING",
            "AWAITING_EXTRA_CONFIRMATION"
          ]
        }
      },
      {
        $set: {
          status: "INVALIDATED"
        }
      }
    );

    throw new CartError(
      409,
      "Cart or profile changed. Preview your order again."
    );
  }

  return {
    confirmation,
    cart,
    user
  };
}