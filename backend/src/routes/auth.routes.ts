import express from "express";
import { z } from "zod";
import { User } from "../user.model.js";
import {
  hashPassword,
  comparePassword,
  generateToken
} from "../services/auth.service.js";

const router = express.Router();

const profileSchema = z.object({
  city: z.enum([
    "Hyderabad",
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Chennai",
    "Pune"
  ]),

  diet: z.enum([
    "veg",
    "nonveg",
    "jain",
    "eggetarian"
  ]),

  allergens: z.array(
    z.string().trim().min(1).max(50).toLowerCase()
  ).max(30).default([]),

  budget: z.number().positive().default(500)
});

const registerSchema = profileSchema.extend({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).refine(
    value => Buffer.byteLength(value, "utf8") <= 72,
    "Password must be at most 72 bytes"
  ),
  address: z.string().trim().min(3).max(300),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional()
});

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).refine(
    value => Buffer.byteLength(value, "utf8") <= 72
  )
});

// User registration
router.post("/register", async (req, res) => {
  try {
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        message: "Invalid registration details",
        errors: result.error.issues
      });
      return;
    }

    const { password, ...profile } = result.data;

    const existingUser = await User.findOne({
      email: profile.email
    });

    if (existingUser) {
      res.status(409).json({
        message: "Email already registered"
      });
      return;
    }

    const passwordHash = await hashPassword(password);

    const user = await User.create({
      ...profile,
      passwordHash,
      isEvalUser: false
    });

    const token = generateToken(user._id.toString());

    res.status(201).json({
      success: true,
      message: "Registration successful",
      token,
      name: user.name
    });

  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === 11000
    ) {
      res.status(409).json({
        message: "Email already registered"
      });
      return;
    }

    res.status(500).json({
      message: "Registration failed"
    });
  }
});

// User login
router.post("/login", async (req, res) => {
  try {
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        message: "Invalid login details"
      });
      return;
    }

    const { email, password } = result.data;

    const user = await User.findOne({
      email,
      isEvalUser: false
    }).select("+passwordHash");

    if (!user || !user.passwordHash) {
      res.status(401).json({
        message: "Invalid email or password"
      });
      return;
    }

    const valid = await comparePassword(
      password,
      user.passwordHash
    );

    if (!valid) {
      res.status(401).json({
        message: "Invalid email or password"
      });
      return;
    }

    const token = generateToken(user._id.toString());

    res.json({
      success: true,
      message: "Login successful",
      token,
      name: user.name
    });

  } catch {
    res.status(500).json({
      message: "Login failed"
    });
  }
});

// Mandatory evaluation token endpoint
router.post("/eval/token", async (req, res) => {
  try {
    const result = profileSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        message: "Invalid evaluation profile",
        errors: result.error.issues
      });
      return;
    }

    const user = await User.create({
      name: "Evaluation User",
      ...result.data,
      isEvalUser: true
    });

    const token = generateToken(user._id.toString());

    res.status(200).json({ token });

  } catch {
    res.status(500).json({
      message: "Evaluation token generation failed"
    });
  }
});

export default router;