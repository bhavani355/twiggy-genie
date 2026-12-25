import express from "express";
import type { Response } from "express";
import { z } from "zod";

import {
  authenticate,
  type AuthRequest
} from "../middleware/auth.middleware.js";

import {
  previewOrder
} from "../services/confirmation.service.js";

import {
  placeOrder
} from "../services/order.service.js";

import {
  trackOrder,
  cancelOrder,
  getOrderHistory
} from "../services/tracking.service.js";

import { CartError } from "../services/cart.service.js";

const router = express.Router();

// Protect all order routes
router.use(authenticate);

// Validate order placement
const placeOrderSchema = z.object({
  confirmationId: z.string().regex(/^[a-f0-9]{64}$/),
  confirmed: z.literal(true),
  budgetApproved: z.boolean().optional(),
  extraConfirmed: z.boolean().optional()
}).strict();

// Validate order ID
const orderIdSchema = z.string().regex(
  /^TWG-[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}$/
);

// Validate cancellation reason
const cancelSchema = z.object({
  reason: z.string().trim().min(1).max(300).optional()
}).strict();

// Central error handling
function handleOrderError(
  error: unknown,
  res: Response
) {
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
      message: "Invalid order details",
      errors: error.issues
    });
    return;
  }

  if (
    error instanceof Error &&
    "code" in error &&
    error.code === 11000
  ) {
    res.status(409).json({
      success: false,
      message: "Duplicate order prevented"
    });
    return;
  }

  console.error(
    "Order operation failed",
    error instanceof Error ? error.name : "Unknown error"
  );

  res.status(500).json({
    success: false,
    message: "Unable to process order"
  });
}

// Preview order
router.post("/preview", async (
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

    const result = await previewOrder(req.userId);

    res.status(200).json(result);

  } catch (error) {
    handleOrderError(error, res);
  }
});

// Place order
router.post("/place", async (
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

    const data = placeOrderSchema.parse(req.body);

    const result = await placeOrder(
      req.userId,
      data
    );

    if (result.success) {
      res.status(201).json(result);
    } else {
      res.status(200).json(result);
    }

  } catch (error) {
    handleOrderError(error, res);
  }
});

// Order history
router.get("/history", async (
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

    const result = await getOrderHistory(
      req.userId
    );

    res.status(200).json(result);

  } catch (error) {
    handleOrderError(error, res);
  }
});

// Track order
router.get("/:orderId/track", async (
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

    const orderId = orderIdSchema.parse(
      req.params.orderId
    );

    const result = await trackOrder(
      req.userId,
      orderId
    );

    res.status(200).json(result);

  } catch (error) {
    handleOrderError(error, res);
  }
});

// Cancel order
router.post("/:orderId/cancel", async (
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

    const orderId = orderIdSchema.parse(
      req.params.orderId
    );

    const data = cancelSchema.parse(req.body ?? {});

    const result = await cancelOrder(
      req.userId,
      orderId,
      data.reason
    );

    res.status(200).json(result);

  } catch (error) {
    handleOrderError(error, res);
  }
});

export default router;