import "dotenv/config";

import {
  processAIRequest
} from "./src/agent/gemini.service.ts";

const port = Number(process.env.PORT) || 5000;

const base = `http://127.0.0.1:${port}`;

try {

  console.log("STARTING TWIGGY GENIE AI TEST");

  // Generate evaluation token
  const response = await fetch(
    `${base}/api/eval/token`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        diet: "veg",
        allergens: ["peanut"],
        city: "Hyderabad",
        budget: 500
      })
    }
  );

  if (!response.ok) {
    throw new Error("Token generation failed");
  }

  const { token } = await response.json();

  if (!token) {
    throw new Error("Token missing");
  }

  console.log("AUTHENTICATION PASSED");

  // Natural language request
  const message =
    "Find vegetarian biryani in Hyderabad " +
    "costing at most 300 rupees. " +
    "I am allergic to peanuts.";

  console.log("\nUSER MESSAGE:");
  console.log(message);

  console.log("\nGemini AI is processing...");

  // Send request to AI agent
  const result = await processAIRequest(
    message,
    token
  );

  if (result.type !== "tool_result") {
    console.log("AI Response:", result.message);
    throw new Error("Expected restaurant search tool");
  }

  console.log("\nAI SELECTED TOOL:");
  console.log(result.tool);

  console.log("\nAI GENERATED ARGUMENTS:");

  console.log(
    JSON.stringify(result.arguments, null, 2)
  );

  if (result.tool !== "search_restaurants") {
    throw new Error("Incorrect tool selected");
  }

  console.log("AUTOMATIC TOOL SELECTION PASSED");

  const args = result.arguments;

  if (
    args.maxPrice !== 300 ||
    args.vegOnly !== true ||
    !/biryani/i.test(
      `${args.query ?? ""} ${args.cuisine ?? ""}`
    )
  ) {
    throw new Error("Search preferences not extracted correctly");
  }

  console.log("FOOD PREFERENCE EXTRACTION PASSED");

  const restaurants = result.data.restaurants;

  if (
    !Array.isArray(restaurants) ||
    restaurants.length === 0
  ) {
    throw new Error("No matching restaurants found");
  }

  console.log("\nRESTAURANT RECOMMENDATIONS");

  console.log(
    "Total restaurants:",
    restaurants.length
  );

  console.table(
    restaurants.map(r => ({
      ID: r.id,
      Restaurant: r.name,
      Cuisine: r.cuisine,
      Rating: r.rating,
      Price: r.minimum_price,
      ETA: r.minimum_eta
    }))
  );

  const dishes = restaurants.flatMap(
    r => r.matching_dishes
  );

  if (dishes.length === 0) {
    throw new Error("No matching dishes found");
  }

  console.log("\nMATCHING DISHES");

  console.table(
    dishes.slice(0, 10).map(d => ({
      ID: d.id,
      Dish: d.name,
      Price: d.price,
      Type: d.veg_type,
      Rating: d.rating,
      ETA: d.eta_minutes
    }))
  );

  // Verify city
  if (!restaurants.every(r => r.city === "Hyderabad")) {
    throw new Error("City validation failed");
  }

  console.log("CITY VALIDATION PASSED");

  // Verify vegetarian preference
  if (!dishes.every(d => d.veg_type === "veg")) {
    throw new Error("Vegetarian validation failed");
  }

  console.log("VEGETARIAN FILTER PASSED");

  // Verify requested price
  if (!dishes.every(d => d.price <= 300)) {
    throw new Error("Price validation failed");
  }

  console.log("PRICE FILTER PASSED");

  // Verify allergen protection
  const blocked = [
    "peanut",
    "peanuts",
    "groundnut",
    "groundnuts"
  ];

  const allergenSafe = dishes.every(d =>
    Array.isArray(d.allergens) &&
    !d.allergens.some(a =>
      blocked.includes(a.trim().toLowerCase())
    )
  );

  if (!allergenSafe) {
    throw new Error("Allergen validation failed");
  }

  console.log("ALLERGEN PROTECTION PASSED");

  console.log("\n=================================");
  console.log("TWIGGY GENIE AI SEARCH TEST PASSED");
  console.log("=================================");

} catch (error) {

  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
}
