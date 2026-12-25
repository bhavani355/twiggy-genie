import express from "express";
import { z } from "zod";

import {
  authenticate,
  type AuthRequest
} from "../middleware/auth.middleware.js";

import {
  searchRestaurants
} from "../services/restaurant.service.js";

import { Restaurant } from "../models.js";
import { User } from "../user.model.js";

const router = express.Router();

// Validate restaurant search filters
const searchSchema = z.object({
  cuisine: z.string().trim().min(1).max(80).optional(),

  query: z.string().trim().min(1).max(100).optional(),

  maxPrice: z.coerce.number().positive().optional(),

  minRating: z.coerce.number().min(0).max(5).optional(),

  minSpice: z.coerce.number().int().min(1).max(5).optional(),

  maxSpice: z.coerce.number().int().min(1).max(5).optional(),

  maxETA: z.coerce.number().positive().optional(),

  vegOnly: z.enum(["true", "false"])
    .transform(value => value === "true")
    .optional(),

  excludeAllergens: z.string()
    .max(300)
    .transform(value =>
      value.split(",")
        .map(item => item.trim().toLowerCase())
        .filter(Boolean)
    )
    .optional()

}).strict().refine(
  data =>
    data.minSpice === undefined ||
    data.maxSpice === undefined ||
    data.minSpice <= data.maxSpice,
  {
    message: "Minimum spice cannot exceed maximum spice"
  }
);

// Search restaurants
router.get("/", authenticate, async (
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

    const result = searchSchema.safeParse(req.query);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid search filters",
        errors: result.error.issues
      });
      return;
    }

    const restaurants = await searchRestaurants(
      req.userId,
      result.data
    );

    res.status(200).json({
      success: true,
      total: restaurants.length,
      restaurants
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to search restaurants"
    });
  }
});

// Get a restaurant's personalized menu
router.get("/:id/menu", authenticate, async (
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

    const idResult = z.string()
      .regex(/^R\d{3}$/)
      .safeParse(req.params.id);

    if (!idResult.success) {
      res.status(400).json({
        message: "Invalid restaurant ID"
      });
      return;
    }

    const restaurantId = idResult.data;

    const user = await User.findById(req.userId)
      .select("city")
      .lean();

    if (!user) {
      res.status(404).json({
        message: "User not found"
      });
      return;
    }

    const restaurant = await Restaurant.findOne({
      id: restaurantId,
      city: user.city
    })
      .select("-description")
      .lean();

    if (!restaurant) {
      res.status(404).json({
        success: false,
        message: "Restaurant unavailable in your city"
      });
      return;
    }

    if (!restaurant.is_open) {
      res.status(409).json({
        success: false,
        message: "Restaurant is currently closed"
      });
      return;
    }

    const filters = searchSchema.safeParse(req.query);

    if (!filters.success) {
      res.status(400).json({
        message: "Invalid menu filters",
        errors: filters.error.issues
      });
      return;
    }

    const restaurants = await searchRestaurants(
      req.userId,
      filters.data
    );

    const selected = restaurants.find(
      item => item.id === restaurantId
    );

    const menu = selected?.matching_dishes ?? [];

    res.status(200).json({
      success: true,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        cuisine: restaurant.cuisine,
        city: restaurant.city,
        rating: restaurant.rating,
        is_open: restaurant.is_open
      },
      totalDishes: menu.length,
      menu
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to fetch restaurant menu"
    });
  }
});

export default router;