import mongoose from "mongoose";
import "dotenv/config";

export async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is missing");
  }

  await mongoose.connect(uri, {
    dbName: "twiggy_genie"
  });

  console.log("MongoDB connected successfully");
}