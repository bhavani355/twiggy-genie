import "dotenv/config";

import {
  generateAgentResponse
} from "./src/agent/response.service.ts";

import {
  getRecommendations,
  getLastOrder
} from "./src/agent/memory.service.ts";

import {
  createInterface
} from "node:readline/promises";

const port = Number(process.env.PORT) || 5000;

const base = `http://127.0.0.1:${port}`;

const rl = createInterface({
  input: process.stdin,
  output: process.stdout
});

async function chat(message, token) {

  console.log("\n=================================");
  console.log("USER:", message);
  console.log("=================================");

  const result = await generateAgentResponse(
    message,
    token
  );

  console.log("\nTWIGGY GENIE:\n");
  console.log(result.message);

  return result;
}

try {

  console.log("STARTING AI ORDER TEST");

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

  // Test 1 - Search food
  const search = await chat(
    "Find vegetarian biryani in Hyderabad under 300 rupees without peanuts",
    token
  );

  const recommendations = getRecommendations(token);

  if (
    !search.success ||
    recommendations.length < 2
  ) {
    throw new Error("Food search failed");
  }

  console.log("\nAI FOOD SEARCH PASSED");

  const selectedDish = recommendations[1];

  // Test 2 - Add dish
  const cart = await chat(
    "Add the second one to my cart",
    token
  );

  if (
    !cart.success ||
    cart.toolUsed !== "add_to_cart" ||
    cart.data?.totalItems !== 1 ||
    cart.data?.totalPrice !== selectedDish.price
  ) {
    throw new Error("Cart addition failed");
  }

  console.log("\nAI ADD TO CART PASSED");

  // Test 3 - Preview order
  const preview = await chat(
    "Place my order",
    token
  );

  if (
    !preview.success ||
    preview.toolUsed !== "preview_order" ||
    preview.data?.totalPrice !== selectedDish.price ||
    preview.data?.exceedsBudget ||
    preview.data?.requiresExtraConfirmation
  ) {
    throw new Error("AI order preview failed");
  }

  console.log("\nAI ORDER PREVIEW PASSED");

  // Test 4 - Verify confirmation ID is hidden
  if (
    preview.data?.confirmationId ||
    /[a-f0-9]{64}/i.test(preview.message)
  ) {
    throw new Error("Confirmation ID exposed");
  }

  console.log("CONFIRMATION ID PROTECTION PASSED");

  // Test 5 - Verify no order placed yet
  if (getLastOrder(token) !== null) {
    throw new Error("Order placed before confirmation");
  }

  console.log("NO PREMATURE ORDER PASSED");

  // Test 6 - Explicit user confirmation
  const answer = await rl.question(
    `\nType YES to place this simulated Rs.${selectedDish.price} order: `
  );

  if (answer.trim() !== "YES") {

    await chat("Cancel checkout", token);

    throw new Error("Checkout cancelled by user");
  }

  const order = await chat(
    "Confirm order",
    token
  );

  if (
    !order.success ||
    order.toolUsed !== "place_order" ||
    !order.data?.orderId ||
    order.data?.status !== "PLACED" ||
    order.data?.totalPrice !== selectedDish.price
  ) {
    throw new Error("AI order placement failed");
  }

  console.log("\nAI ORDER PLACEMENT PASSED");

  // Test 7 - Order memory
  const savedOrderId = getLastOrder(token);

  if (savedOrderId !== order.data.orderId) {
    throw new Error("Order memory failed");
  }

  console.log("ORDER ID MEMORY PASSED");

  // Test 8 - Duplicate confirmation protection
  const duplicate = await chat(
    "Confirm order",
    token
  );

  if (
    duplicate.success !== false ||
    !duplicate.message.includes("no pending")
  ) {
    throw new Error("Duplicate protection failed");
  }

  console.log("\nDUPLICATE ORDER BLOCKED PASSED");

  // Test 9 - Automatic cart clearing
  const finalCart = await chat(
    "Show my cart",
    token
  );

  if (
    !finalCart.success ||
    finalCart.data?.totalItems !== 0 ||
    finalCart.data?.totalPrice !== 0
  ) {
    throw new Error("Cart clearing failed");
  }

  console.log("\nAUTOMATIC CART CLEARING PASSED");

  console.log("\n=================================");
  console.log("ALL AI ORDER TESTS PASSED");
  console.log("=================================");

} catch (error) {

  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;

} finally {

  rl.close();
}
