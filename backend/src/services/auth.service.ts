import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import "dotenv/config";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET is missing or invalid");
}

const secret: string = JWT_SECRET;

// Encrypt passwords using one-way hashing
export async function hashPassword(
  password: string
): Promise<string> {
  return bcrypt.hash(password, 12);
}

// Verify login password
export async function comparePassword(
  password: string,
  hashedPassword: string
): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword);
}

// Generate authentication token
export function generateToken(userId: string): string {
  return jwt.sign(
    {},
    secret,
    {
      subject: userId,
      expiresIn: "24h",
      algorithm: "HS256",
      issuer: "twiggy-genie",
      audience: "twiggy-api"
    }
  );
}

// Verify authentication token
export function verifyToken(token: string): string {
  const decoded = jwt.verify(token, secret, {
    algorithms: ["HS256"],
    issuer: "twiggy-genie",
    audience: "twiggy-api"
  });

  if (
    typeof decoded === "string" ||
    typeof decoded.sub !== "string" ||
    !decoded.sub
  ) {
    throw new Error("Invalid token");
  }

  return decoded.sub;
}