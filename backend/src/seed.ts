import mongoose from "mongoose";
import { readFile } from "node:fs/promises";
import { connectDB } from "./db.js";
import { Restaurant, Dish } from "./models.js";

async function seed() {
  try {
    await connectDB();

    const restaurants = JSON.parse(
      await readFile(
        new URL("../../dataset/restaurants.json", import.meta.url),
        "utf-8"
      )
    );

    const dishes = JSON.parse(
      await readFile(
        new URL("../../dataset/dishes.json", import.meta.url),
        "utf-8"
      )
    );

    await Restaurant.init();
    await Dish.init();

    await Restaurant.bulkWrite(
      restaurants.map((item: any) => ({
        updateOne: {
          filter: { id: item.id },
          update: { $set: item },
          upsert: true
        }
      }))
    );

    await Dish.bulkWrite(
      dishes.map((item: any) => ({
        updateOne: {
          filter: { id: item.id },
          update: { $set: item },
          upsert: true
        }
      }))
    );

    console.log("Dataset imported successfully");
    console.log("Restaurants:", await Restaurant.countDocuments());
    console.log("Dishes:", await Dish.countDocuments());

  } catch (error) {
    console.error("Dataset import failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();