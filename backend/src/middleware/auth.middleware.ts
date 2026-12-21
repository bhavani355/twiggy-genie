import type {
  Request,
  Response,
  NextFunction
} from "express";

import { verifyToken } from "../services/auth.service.js";
import { User } from "../user.model.js";
import mongoose from "mongoose";

export interface AuthRequest extends Request {
  userId?: string;
}

export async function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {

  const authorization = req.headers.authorization;
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    res.status(401).json({
      success: false,
      message: "Authentication token required"
    });
    return;
  }

  let userId: string;

  try {
    userId = verifyToken(match[1]);

    if (!mongoose.isObjectIdOrHexString(userId)) {
      throw new Error("Invalid user ID");
    }
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token"
    });
    return;
  }

  try {
    const user = await User.exists({ _id: userId });

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User not found"
      });
      return;
    }

    req.userId = userId;
    next();

  } catch {
    res.status(503).json({
      success: false,
      message: "Authentication service unavailable"
    });
  }
}