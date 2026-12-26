import chatRoutes from "./routes/chat.routes.js";

import express from "express";
import cors from "cors";
import "dotenv/config";

import { connectDB } from "./db.js";
import { Restaurant, Dish } from "./models.js";

import authRoutes from "./routes/auth.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import restaurantRoutes from "./routes/restaurant.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";

import { startOrderSimulator } from "./services/tracking.service.js";

import mcpRoutes from "./mcp/mcp.routes.js";

const app = express();
app.use(express.static("../frontend/dist"));

// CORS configuration
app.use(
  cors({
    origin: "http://localhost:5173"
  })
);

// JSON request body configuration
app.use(express.json({ limit: "100kb" }));

// Authentication routes
app.use("/api", authRoutes);

// User profile routes
app.use("/api/profile", profileRoutes);

// Restaurant and menu routes
app.use("/api/restaurants", restaurantRoutes);

// Cart management routes
app.use("/api/cart", cartRoutes);

// Order management routes
app.use("/api/orders", orderRoutes);

// MCP Streamable HTTP endpoint
app.use("/mcp", mcpRoutes);

// AI Chat API
app.use("/api/chat", chatRoutes);

// Health check endpoint
app.get("/api/health", async (req, res) => {
  try {
    const restaurantCount =
      await Restaurant.countDocuments();

    const dishCount =
      await Dish.countDocuments();

    res.status(200).json({
      status: "healthy",
      application: "Twiggy Genie",
      database: "connected",
      restaurants: restaurantCount,
      dishes: dishCount
    });

  } catch {
    res.status(503).json({
      status: "unhealthy",
      database: "disconnected"
    });
  }
});

const PORT = Number(process.env.PORT) || 5000;

// Start backend server
async function start() {
  console.log("Connecting to MongoDB...");

  await connectDB();

  const server = app.listen(PORT, () => {
    console.log(
      `Twiggy Genie running on port ${PORT}`
    );

    console.log(
      `MCP endpoint: http://localhost:${PORT}/mcp`
    );

    startOrderSimulator();
  });

  server.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EADDRINUSE") {
      console.error(
        `Port ${PORT} is already in use`
      );
    } else {
      console.error(
        "Server error:",
        error.code
      );
    }

    process.exit(1);
  });
}

// Handle startup errors
start().catch((error) => {
  console.error("Server startup failed");

  console.error("Error type:", error.name);

  console.error("Error code:", error.code);

  console.error(
    "Reason:",
    String(error.message).replace(
      /mongodb(?:\+srv)?:\/\/[^\s]+/gi,
      "[REDACTED]"
    )
  );

  process.exit(1);
});