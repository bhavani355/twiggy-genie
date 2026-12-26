import { measured } from "../agent/metrics.js";
import express from "express";
import { z } from "zod";

import {
  authenticate,
  type AuthRequest
} from "../middleware/auth.middleware.js";

import {
  generateAgentResponse
} from "../agent/response.service.js";

import {
  clearConversationMemory
} from "../agent/memory.service.js";

import {
  clearPendingCheckout
} from "../agent/order.agent.js";

const router = express.Router();

// ========================================
// CHAT REQUEST VALIDATION
// ========================================

const chatSchema = z.object({
  message: z.string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(2000, "Message is too long")
}).strict();

// ========================================
// EXTRACT AUTHENTICATION TOKEN
// ========================================

function extractToken(
  authorization: string | undefined
): string | null {

  if (!authorization) {
    return null;
  }

  const match = authorization.match(
    /^Bearer\s+(\S+)$/i
  );

  return match?.[1] ?? null;
}

// ========================================
// CHAT MESSAGE ENDPOINT
// POST /api/chat
// ========================================

router.post(
  "/",
  authenticate,
  async (req: AuthRequest, res) => {

    try {

      // Verify authenticated user
      if (!req.userId) {

        res.status(401).json({
          success: false,
          message: "Authentication required"
        });

        return;
      }

      // Extract verified bearer token
      const token = extractToken(
        req.headers.authorization
      );

      if (!token) {

        res.status(401).json({
          success: false,
          message: "Invalid authentication token"
        });

        return;
      }

      // Validate message
      const validation = chatSchema.safeParse(
        req.body
      );

      if (!validation.success) {

        res.status(400).json({
          success: false,
          message: "Invalid chat request",

          errors: validation.error.issues.map(
            issue => issue.message
          )
        });

        return;
      }

      const { message } = validation.data;

      // Process message through AI agent
      const {result,metrics} = await measured(() => generateAgentResponse(message,token));

      // Prevent caching private conversations
      res.set("Cache-Control", "no-store");

      // Return conversational response
      res.status(200).json({
        success: result.success,
        metrics,

        message: result.message,

        toolUsed: result.toolUsed ?? null,

        data:
          "data" in result
            ? result.data
            : null,

        timestamp: new Date().toISOString()
      });

    } catch (error) {

      console.error(
        "Chat processing error:",
        error instanceof Error
          ? error.name
          : "Unknown error"
      );

      res.status(500).json({
        success: false,
        message:
          "Unable to process your message. Please try again."
      });
    }
  }
);

// ========================================
// CLEAR CONVERSATION MEMORY
// POST /api/chat/reset
// ========================================

router.post(
  "/reset",
  authenticate,
  async (req: AuthRequest, res) => {

    try {

      if (!req.userId) {

        res.status(401).json({
          success: false,
          message: "Authentication required"
        });

        return;
      }

      const token = extractToken(
        req.headers.authorization
      );

      if (!token) {

        res.status(401).json({
          success: false,
          message: "Invalid authentication token"
        });

        return;
      }

      // Clear remembered recommendations
      clearConversationMemory(token);

      // Clear pending conversational checkout
      clearPendingCheckout(token);

      res.set("Cache-Control", "no-store");

      res.status(200).json({
        success: true,

        message:
          "Conversation memory cleared successfully.",

        timestamp: new Date().toISOString()
      });

    } catch (error) {

      console.error(
        "Chat reset error:",
        error instanceof Error
          ? error.name
          : "Unknown error"
      );

      res.status(500).json({
        success: false,
        message: "Unable to reset conversation"
      });
    }
  }
);

export default router;