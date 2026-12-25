import { Restaurant, Dish } from "../models.js";
import { User } from "../user.model.js";

import {
  calculateETA,
  getUserCoordinates
} from "./eta.service.js";

export interface SearchFilters {
  cuisine?: string;
  query?: string;
  maxPrice?: number;
  minRating?: number;
  minSpice?: number;
  maxSpice?: number;
  maxETA?: number;
  vegOnly?: boolean;
  excludeAllergens?: string[];
}

// Normalize allergen names
export function normalizeAllergen(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const aliases: Record<string, string> = {
    peanuts: "peanut",
    groundnut: "peanut",
    groundnuts: "peanut",
    milk: "dairy",
    eggs: "egg",
    soya: "soy",
    tree_nuts: "tree_nut"
  };

  return Object.hasOwn(aliases, normalized)
    ? aliases[normalized]
    : normalized;
}

// Check dietary restrictions
export function isDietAllowed(
  diet: string,
  vegType: string,
  jainFriendly: boolean
): boolean {

  switch (diet) {
    case "veg":
      return vegType === "veg";

    case "jain":
      return vegType === "veg" && jainFriendly;

    case "eggetarian":
      return vegType === "veg" || vegType === "egg";

    case "nonveg":
      return ["veg", "egg", "nonveg"].includes(vegType);

    default:
      return false;
  }
}

// Check allergen restrictions
export function isAllergenSafe(
  dishAllergens: string[] | undefined,
  userAllergens: string[]
): boolean {

  if (!Array.isArray(dishAllergens)) {
    return false;
  }

  const supportedAllergens = new Set([
    "peanut",
    "dairy",
    "gluten",
    "egg",
    "soy",
    "shellfish",
    "tree_nut"
  ]);

  const blocked = userAllergens.map(normalizeAllergen);

  if (blocked.some(a => !supportedAllergens.has(a))) {
    return false;
  }

  const ingredients = dishAllergens.map(normalizeAllergen);

  return !ingredients.some(a => blocked.includes(a));
}

// Search restaurants and matching dishes
export async function searchRestaurants(
  userId: string,
  filters: SearchFilters = {}
) {
  const user = await User.findById(userId).lean();

  if (!user) {
    throw new Error("User not found");
  }

  const location = getUserCoordinates(
    user.city,
    user.lat,
    user.lng
  );

  // Only open restaurants in the user's city
  const restaurants = await Restaurant.find({
    city: user.city,
    is_open: true
  })
    .select("-description")
    .lean();

  const restaurantIds = restaurants.map(r => r.id);

  const dishes = await Dish.find({
    restaurant_id: { $in: restaurantIds }
  }).lean();

  const effectiveBudget = Math.min(
    filters.maxPrice ?? user.budget,
    user.budget
  );

  const blockedAllergens = [
    ...user.allergens,
    ...(filters.excludeAllergens ?? [])
  ];

  const query = filters.query?.trim().toLowerCase();

  const results = [];

  for (const restaurant of restaurants) {

    // Cuisine filter
    if (
      filters.cuisine &&
      !restaurant.cuisine.toLowerCase().includes(
        filters.cuisine.trim().toLowerCase()
      )
    ) {
      continue;
    }

    // Restaurant rating filter
    if (
      filters.minRating !== undefined &&
      restaurant.rating < filters.minRating
    ) {
      continue;
    }

    const matchingDishes = dishes
      .filter(dish =>
        dish.restaurant_id === restaurant.id
      )
      .filter(dish => {

        // Dietary restrictions
        if (
          !isDietAllowed(
            user.diet,
            dish.veg_type,
            dish.jain_friendly
          )
        ) {
          return false;
        }

        // Additional vegetarian filter
        if (
          filters.vegOnly &&
          dish.veg_type !== "veg"
        ) {
          return false;
        }

        // Allergen protection
        if (
          !isAllergenSafe(
            dish.allergens,
            blockedAllergens
          )
        ) {
          return false;
        }

        // Price filter
        if (dish.price > effectiveBudget) {
          return false;
        }

        // Minimum spice level
        if (
          filters.minSpice !== undefined &&
          dish.spice_level < filters.minSpice
        ) {
          return false;
        }

        // Maximum spice level
        if (
          filters.maxSpice !== undefined &&
          dish.spice_level > filters.maxSpice
        ) {
          return false;
        }

        // Search by dish, restaurant or cuisine
        if (
          query &&
          !dish.name.toLowerCase().includes(query) &&
          !restaurant.name.toLowerCase().includes(query) &&
          !restaurant.cuisine.toLowerCase().includes(query)
        ) {
          return false;
        }

        return true;
      })
      .map(dish => {

        const eta = calculateETA(
          restaurant.lat,
          restaurant.lng,
          location.lat,
          location.lng,
          dish.prep_minutes
        );

        return {
          id: dish.id,
          name: dish.name,
          price: dish.price,
          veg_type: dish.veg_type,
          jain_friendly: dish.jain_friendly,
          spice_level: dish.spice_level,
          allergens: dish.allergens,
          rating: dish.rating,
          ...eta
        };
      })
      .filter(dish =>
        filters.maxETA === undefined ||
        dish.eta_minutes <= filters.maxETA
      )
      .sort((a, b) =>
        b.rating - a.rating ||
        a.price - b.price
      );

    if (matchingDishes.length === 0) {
      continue;
    }

    results.push({
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      rating: restaurant.rating,
      is_open: restaurant.is_open,
      price_band: restaurant.price_band,

      minimum_price: Math.min(
        ...matchingDishes.map(d => d.price)
      ),

      minimum_eta: Math.min(
        ...matchingDishes.map(d => d.eta_minutes)
      ),

      matching_dishes: matchingDishes
    });
  }

  return results.sort((a, b) =>
    b.rating - a.rating ||
    a.minimum_eta - b.minimum_eta
  );
}