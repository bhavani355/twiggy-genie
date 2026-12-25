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

  console.log("\nTool used:", result.toolUsed);

  return result;
}

try {

  console.log("STARTING COMPLETE AI WORKFLOW TEST");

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

  // Test 1 - No previous order
  const noOrder = await chat(
    "Where is my order?",
    token
  );

  if (
    noOrder.success !== false ||
    !/recent order/i.test(noOrder.message)
  ) {
    throw new Error("Missing order protection failed");
  }

  console.log("\nNO PREVIOUS ORDER TEST PASSED");

  // Test 2 - Search restaurants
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

  const selectedDish = recommendations[1];

  console.log("\nFOOD SEARCH PASSED");

  // Test 3 - Add selected dish
  const cart = await chat(
    "Add the second one to my cart",
    token
  );

  if (
    !cart.success ||
    cart.toolUsed !== "add_to_cart" ||
    cart.data?.totalItems !== 1 ||
    cart.data?.items[0]?.dishId !== selectedDish.dishId
  ) {
    throw new Error("Cart addition failed");
  }

  console.log("\nCART ADDITION PASSED");

  // Test 4 - Preview order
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
    throw new Error("Order preview failed");
  }

  console.log("\nORDER PREVIEW PASSED");

  // Explicit approval for simulated placement and cancellation
  const answer = await rl.question(
    `\nType YES to place and immediately cancel this simulated Rs.${selectedDish.price} order: `
  );

  if (answer.trim() !== "YES") {

    await chat("Cancel checkout", token);

    throw new Error("Test cancelled by user");
  }

  // Test 5 - Place order
  const order = await chat(
    "Confirm order",
    token
  );

  if (
    !order.success ||
    !order.data?.orderId ||
    order.data?.status !== "PLACED"
  ) {
    throw new Error("Order placement failed");
  }

  console.log("\nORDER PLACEMENT PASSED");

  // Test 6 - Verify order memory
  if (getLastOrder(token) !== order.data.orderId) {
    throw new Error("Order memory failed");
  }

  console.log("ORDER MEMORY PASSED");

  // Test 7 - Track order
  const tracking = await chat(
    "Where is my order?",
    token
  );

  if (
    !tracking.success ||
    tracking.toolUsed !== "track_order" ||
    tracking.data?.orderId !== order.data.orderId ||
    !["PLACED", "ACCEPTED"].includes(
      tracking.data?.status
    )
  ) {
    throw new Error("AI tracking failed");
  }

  console.log("\nAI ORDER TRACKING PASSED");

  // Test 8 - Cancel order
  const cancellation = await chat(
    "Cancel my last order",
    token
  );

  if (
    !cancellation.success ||
    cancellation.toolUsed !== "cancel_order" ||
    cancellation.data?.status !== "CANCELLED" ||
    cancellation.data?.orderId !== order.data.orderId
  ) {
    throw new Error("AI cancellation failed");
  }

  console.log("\nAI ORDER CANCELLATION PASSED");

  // Test 9 - Verify cancelled order
  const cancelled = await chat(
    "What is my order status?",
    token
  );

  if (
    !cancelled.success ||
    cancelled.data?.status !== "CANCELLED" ||
    cancelled.data?.simulatedRemainingSeconds !== 0
  ) {
    throw new Error("Cancelled order tracking failed");
  }

  console.log("\nCANCELLED ORDER TRACKING PASSED");

  // Test 10 - Duplicate cancellation
  const duplicate = await chat(
    "Cancel my last order",
    token
  );

  if (
    duplicate.success !== false ||
    !/already been cancelled/i.test(duplicate.message)
  ) {
    throw new Error("Duplicate cancellation protection failed");
  }

  console.log("\nDUPLICATE CANCELLATION BLOCKED PASSED");

  // Test 11 - Verify cart clearing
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

  console.log("\n======================================");
  console.log("ALL AI AGENT WORKFLOW TESTS PASSED");
  console.log("TWIGGY GENIE AI WORKFLOW SUCCESSFUL");
  console.log("======================================");

} catch (error) {

  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;

} finally {

  rl.close();
}
