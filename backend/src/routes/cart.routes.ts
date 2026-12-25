import express from "express";
import type { Response } from "express";
import { z } from "zod";

import {
  authenticate,
  type AuthRequest
} from "../middleware/auth.middleware.js";

import {
  addToCart,
  viewCart,
  updateCartItem,
  removeCartItem,
  clearCart,
  CartError
} from "../services/cart.service.js";

const router = express.Router();

// Protect all cart routes
router.use(authenticate);

// Validate dish ID
const dishIdSchema = z.string().regex(/^D\d{4}$/);

// Validate add-to-cart requests
const addSchema = z.object({
  dishId: dishIdSchema,
  quantity: z.number().int().min(1).max(100).default(1)
}).strict();

// Validate quantity updates
const updateSchema = z.object({
  quantity: z.number().int().min(1).max(100)
}).strict();

// Handle cart errors
function handleCartError(error: unknown, res: Response) {
  if (error instanceof CartError) {
    res.status(error.status).json({
      success: false,
      message: error.message
    });
    return;
  }

  if (error instanceof z.ZodError) {
    res.status(400).json({
      success: false,
      message: "Invalid cart details",
      errors: error.issues
    });
    return;
  }

  if (
    error instanceof Error &&
    error.name === "VersionError"
  ) {
    res.status(409).json({
      success: false,
      message: "Cart changed. Please refresh and retry."
    });
    return;
  }

  res.status(500).json({
    success: false,
    message: "Unable to process cart request"
  });
}

// Add item to cart
router.post("/add", async (
  req: AuthRequest,
  res
) => {
  try {
    if (!req.userId) {
      res.status(401).json({
        message: "Authentication required"
      });
      return;
    }

    const data = addSchema.parse(req.body);

    const cart = await addToCart(
      req.userId,
      data.dishId,
      data.quantity
    );

    res.status(200).json({
      success: true,
      message: "Item added successfully",
      cart
    });

  } catch (error) {
    handleCartError(error, res);
  }
});

// View cart
router.get("/", async (
  req: AuthRequest,
  res
) => {
  try {
    if (!req.userId) {
      res.status(401).json({
        message: "Authentication required"
      });
      return;
    }

    const cart = await viewCart(req.userId);

    res.status(200).json({
      success: true,
      cart
    });

  } catch (error) {
    handleCartError(error, res);
  }
});

// Update item quantity
router.patch("/items/:dishId", async (
  req: AuthRequest,
  res
) => {
  try {
    if (!req.userId) {
      res.status(401).json({
        message: "Authentication required"
      });
      return;
    }

    const dishId = dishIdSchema.parse(
      req.params.dishId
    );

    const data = updateSchema.parse(req.body);

    const cart = await updateCartItem(
      req.userId,
      dishId,
      data.quantity
    );

    res.status(200).json({
      success: true,
      message: "Quantity updated successfully",
      cart
    });

  } catch (error) {
    handleCartError(error, res);
  }
});

// Remove individual item
router.delete("/items/:dishId", async (
  req: AuthRequest,
  res
) => {
  try {
    if (!req.userId) {
      res.status(401).json({
        message: "Authentication required"
      });
      return;
    }

    const dishId = dishIdSchema.parse(
      req.params.dishId
    );

    const cart = await removeCartItem(
      req.userId,
      dishId
    );

    res.status(200).json({
      success: true,
      message: "Item removed successfully",
      cart
    });

  } catch (error) {
    handleCartError(error, res);
  }
});

// Clear entire cart
router.delete("/clear", async (
  req: AuthRequest,
  res
) => {
  try {
    if (!req.userId) {
      res.status(401).json({
        message: "Authentication required"
      });
      return;
    }

    const cart = await clearCart(req.userId);

    res.status(200).json({
      success: true,
      message: "Cart cleared successfully",
      cart
    });

  } catch (error) {
    handleCartError(error, res);
  }
});

export default router;