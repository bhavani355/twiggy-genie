import express from "express";
import { z } from "zod";
import { User } from "../user.model.js";
import {
  authenticate,
  type AuthRequest
} from "../middleware/auth.middleware.js";

const router = express.Router();

const updateSchema = z.object({
  name: z.string().trim().min(2).max(100),

  city: z.enum([
    "Hyderabad",
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Chennai",
    "Pune"
  ]),

  address: z.string().trim().min(3).max(300),

  diet: z.enum([
    "veg",
    "nonveg",
    "jain",
    "eggetarian"
  ]),

  allergens: z.array(
    z.string().trim().min(1).max(50).toLowerCase()
  ).max(30),

  budget: z.number().positive(),

  lat: z.number().min(-90).max(90),

  lng: z.number().min(-180).max(180)

}).partial().strict();

const profileFields =
  "name email city address diet allergens budget lat lng";

// Get authenticated user's profile
router.get("/", authenticate, async (
  req: AuthRequest,
  res
) => {
  try {
    const user = await User.findById(req.userId)
      .select(profileFields);

    if (!user) {
      res.status(404).json({
        message: "User not found"
      });
      return;
    }

    res.json({
      success: true,
      profile: user
    });

  } catch {
    res.status(500).json({
      message: "Unable to fetch profile"
    });
  }
});

// Update authenticated user's profile
router.patch("/", authenticate, async (
  req: AuthRequest,
  res
) => {
  try {
    const result = updateSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        message: "Invalid profile details",
        errors: result.error.issues
      });
      return;
    }

    if (Object.keys(result.data).length === 0) {
      res.status(400).json({
        message: "Provide at least one field"
      });
      return;
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: result.data },
      {
        new: true,
        runValidators: true
      }
    ).select(profileFields);

    if (!user) {
      res.status(404).json({
        message: "User not found"
      });
      return;
    }

    res.json({
      success: true,
      message: "Profile updated successfully",
      profile: user
    });

  } catch {
    res.status(500).json({
      message: "Unable to update profile"
    });
  }
});

export default router;