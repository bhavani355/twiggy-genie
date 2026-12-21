import express from "express";
import cors from "cors";
import "dotenv/config";
import { connectDB } from "./db.js";
import { Restaurant, Dish } from "./models.js";
import authRoutes from "./routes/auth.routes.js";
import profileRoutes from "./routes/profile.routes.js";

const app = express();

app.use(cors({
  origin: "http://localhost:5173"
}));

app.use(express.json({ limit: "100kb" }));

// Authentication routes
app.use("/api", authRoutes);

// User profile routes
app.use("/api/profile", profileRoutes);

// Health check
app.get("/api/health", async (req, res) => {
  try {
    res.json({
      status: "healthy",
      application: "Twiggy Genie",
      database: "connected",
      restaurants: await Restaurant.countDocuments(),
      dishes: await Dish.countDocuments()
    });
  } catch {
    res.status(503).json({
      status: "unhealthy"
    });
  }
});

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Twiggy Genie running on port ${PORT}`);
  });
}

start().catch(() => {
  console.error("Server startup failed");
  process.exit(1);
});