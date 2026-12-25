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

  console.log("STARTING HIGH VALUE AI ORDER TEST");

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

  // Test 1 - Retrieve menu
  const menu = await chat(
    "Show me the menu of restaurant R076",
    token
  );

  const recommendations = getRecommendations(token);

  if (
    !menu.success ||
    recommendations.length === 0
  ) {
    throw new Error("Menu retrieval failed");
  }

  console.log("\nMENU RETRIEVAL PASSED");

  const selectedDish = recommendations[0];

  const expectedTotal = selectedDish.price * 10;

  if (expectedTotal <= 2000) {
    throw new Error("Selected dish total is too low");
  }

  // Test 2 - Add 10 quantities
  const cart = await chat(
    "Add 10 of the first one to my cart",
    token
  );

  if (
    !cart.success ||
    cart.data?.totalItems !== 10 ||
    cart.data?.totalPrice !== expectedTotal ||
    !cart.data?.exceedsBudget ||
    !cart.data?.requiresExtraConfirmation
  ) {
    throw new Error("High-value cart validation failed");
  }

  console.log("\nHIGH VALUE CART PASSED");

  // Test 3 - Preview order
  const preview = await chat(
    "Place my order",
    token
  );

  if (
    !preview.success ||
    preview.toolUsed !== "preview_order" ||
    !preview.data?.exceedsBudget ||
    !preview.data?.requiresExtraConfirmation
  ) {
    throw new Error("High-value preview failed");
  }

  console.log("\nHIGH VALUE PREVIEW PASSED");

  // Test 4 - Reject ordinary confirmation
  const blocked = await chat(
    "Confirm order",
    token
  );

  if (
    blocked.success !== false ||
    !/budget/i.test(blocked.message) ||
    getLastOrder(token) !== null
  ) {
    throw new Error("Budget protection failed");
  }

  console.log("\nBUDGET PROTECTION PASSED");

  // Test 5 - Explicit budget approval
  const firstAnswer = await rl.question(
    `Approve simulated Rs.${expectedTotal} order above budget? Type YES: `
  );

  if (firstAnswer.trim() !== "YES") {

    await chat("Cancel checkout", token);

    throw new Error("Checkout cancelled by user");
  }

  const first = await chat(
    "I approve the budget and confirm the order",
    token
  );

  if (
    !first.success ||
    first.data?.requiresExtraConfirmation !== true ||
    first.data?.orderPlaced !== false ||
    getLastOrder(token) !== null
  ) {
    throw new Error("Extra confirmation request failed");
  }

  console.log("\nEXTRA CONFIRMATION REQUESTED PASSED");

  // Test 6 - Reject missing second confirmation
  const missing = await chat(
    "Confirm order",
    token
  );

  if (
    missing.success !== false ||
    !/second confirmation/i.test(missing.message) ||
    getLastOrder(token) !== null
  ) {
    throw new Error("Second confirmation protection failed");
  }

  console.log("\nSECOND CONFIRMATION PROTECTION PASSED");

  // Test 7 - Second explicit approval
  const secondAnswer = await rl.question(
    `Confirm again to place simulated Rs.${expectedTotal} order? Type YES: `
  );

  if (secondAnswer.trim() !== "YES") {

    await chat("Cancel checkout", token);

    throw new Error("Checkout cancelled by user");
  }

  const order = await chat(
    "Confirm again",
    token
  );

  if (
    !order.success ||
    !order.data?.orderId ||
    order.data?.status !== "PLACED" ||
    order.data?.totalPrice !== expectedTotal
  ) {
    throw new Error("Double confirmation failed");
  }

  console.log("\nDOUBLE CONFIRMATION PASSED");

  // Test 8 - Order memory
  if (getLastOrder(token) !== order.data.orderId) {
    throw new Error("Order memory failed");
  }

  console.log("ORDER MEMORY PASSED");

  // Test 9 - Duplicate protection
  const duplicate = await chat(
    "Confirm again",
    token
  );

  if (
    duplicate.success !== false ||
    !/no pending/i.test(duplicate.message)
  ) {
    throw new Error("Duplicate protection failed");
  }

  console.log("\nDUPLICATE ORDER BLOCKED PASSED");

  // Test 10 - Cart clearing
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

  console.log("\nCART CLEARING PASSED");

  console.log("\n=================================");
  console.log("ALL HIGH VALUE AI TESTS PASSED");
  console.log("=================================");

} catch (error) {

  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;

} finally {

  rl.close();
}
