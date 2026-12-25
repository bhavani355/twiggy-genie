import { Router } from "express";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";

import {
  authenticate,
  type AuthRequest
} from "../middleware/auth.middleware.js";

import { createMcpServer } from "./mcp.server.js";

const router = Router();

router.all("/", authenticate, async (req: AuthRequest, res) => {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({
        error: "Authentication required"
      });
      return;
    }

    const origin = req.get("origin");

    const allowedOrigins = [
      "http://localhost:5173",
      "http://localhost:5000",
      "http://127.0.0.1:5000"
    ];

    if (origin && !allowedOrigins.includes(origin)) {
      res.status(403).json({
        error: "Origin not allowed"
      });
      return;
    }

    const handler = createMcpHandler(() =>
      createMcpServer(userId)
    );

    const nodeHandler = toNodeHandler(handler);

    res.once("close", () => {
      void handler.close().catch(() => {
        console.error("MCP cleanup failed");
      });
    });

    await nodeHandler(req, res, req.body);

  } catch (error) {
    console.error(
      "MCP request failed:",
      error instanceof Error ? error.name : "Unknown error"
    );

    if (!res.headersSent) {
      res.status(500).json({
        error: "MCP request failed"
      });
    }
  }
});

export default router;