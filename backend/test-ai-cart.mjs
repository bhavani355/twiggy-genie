import "dotenv/config";

import {
  generateAgentResponse
} from "./src/agent/response.service.ts";

import {
  getRecommendations,
  getSelectedDish
} from "./src/agent/memory.service.ts";

const port = Number(process.env.PORT) || 5000;

const base = `http://127.0.0.1:${port}`;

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

  console.log("STARTING AI CART MANAGEMENT TEST");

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
    throw new Error("Food recommendation failed");
  }

  console.log("\nFOOD RECOMMENDATION PASSED");

  const expectedDish = recommendations[1];

  // Test 2 - Add second recommendation
  const added = await chat(
    "Add the second one to my cart",
    token
  );

  if (
    !added.success ||
    added.toolUsed !== "add_to_cart" ||
    added.data?.totalItems !== 1 ||
    added.data?.items[0]?.dishId !== expectedDish.dishId ||
    added.data?.totalPrice !== expectedDish.price
  ) {
    throw new Error("Conversational add to cart failed");
  }

  console.log("\nAI ADD TO CART PASSED");

  // Test 3 - Selected dish memory
  const selected = getSelectedDish(token);

  if (
    selected?.dishId !== expectedDish.dishId
  ) {
    throw new Error("Selected dish memory failed");
  }

  console.log("SELECTED DISH MEMORY PASSED");

  // Test 4 - View shopping cart
  const cart = await chat(
    "Show my shopping cart",
    token
  );

  if (
    !cart.success ||
    cart.toolUsed !== "view_cart" ||
    cart.data?.totalItems !== 1 ||
    cart.data?.totalPrice !== expectedDish.price
  ) {
    throw new Error("Cart retrieval failed");
  }

  console.log("\nAI VIEW CART PASSED");

  // Test 5 - Add previously selected dish
  const repeat = await chat(
    "Add it to my cart",
    token
  );

  if (
    !repeat.success ||
    repeat.data?.totalItems !== 2 ||
    repeat.data?.items[0]?.dishId !== expectedDish.dishId ||
    repeat.data?.totalPrice !== expectedDish.price * 2
  ) {
    throw new Error("Follow-up cart addition failed");
  }

  console.log("\nFOLLOW-UP CART ADDITION PASSED");

  // Test 6 - Add two more quantities
  const quantity = await chat(
    "Add 2 of the second one",
    token
  );

  if (
    !quantity.success ||
    quantity.data?.totalItems !== 4 ||
    quantity.data?.totalPrice !== expectedDish.price * 4
  ) {
    throw new Error("Quantity addition failed");
  }

  console.log("\nQUANTITY ADDITION PASSED");

  // Test 7 - Budget warning
  if (
    quantity.data.totalPrice > 500 &&
    quantity.data.exceedsBudget === true &&
    quantity.message.includes("exceeds your budget")
  ) {
    console.log("BUDGET WARNING PASSED");
  } else {
    throw new Error("Budget warning test failed");
  }

  // Test 8 - Invalid selection protection
  const invalid = await chat(
    "Add the tenth one to my cart",
    token
  );

  if (invalid.success !== false) {
    throw new Error("Invalid selection was accepted");
  }

  console.log("\nINVALID SELECTION BLOCKED PASSED");

  // Test 9 - Verify cart is unchanged
  const finalCart = await chat(
    "Show my cart",
    token
  );

  if (
    !finalCart.success ||
    finalCart.data?.totalItems !== 4 ||
    finalCart.data?.totalPrice !== expectedDish.price * 4
  ) {
    throw new Error("Cart persistence failed");
  }

  console.log("\nCART PERSISTENCE PASSED");

  console.log("\n=================================");
  console.log("ALL AI CART MANAGEMENT TESTS PASSED");
  console.log("=================================");

} catch (error) {

  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
}
