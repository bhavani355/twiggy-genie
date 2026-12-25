import "dotenv/config";

import {
  generateAgentResponse
} from "./src/agent/response.service.ts";

import {
  getRecommendations,
  getSelectedDish,
  clearConversationMemory
} from "./src/agent/memory.service.ts";

const port = Number(process.env.PORT) || 5000;

const base = `http://127.0.0.1:${port}`;

async function createToken() {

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

  return token;
}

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

  if (!result.success) {
    throw new Error("Conversation failed");
  }

  return result;
}

try {

  console.log("STARTING CONVERSATION MEMORY TEST");

  const token = await createToken();

  console.log("AUTHENTICATION PASSED");

  // Test 1 - Restaurant recommendations
  const search = await chat(
    "Find vegetarian biryani in Hyderabad under 300 rupees without peanuts",
    token
  );

  const recommendations =
    getRecommendations(token);

  if (
    search.toolUsed !== "search_restaurants" ||
    recommendations.length < 3
  ) {
    throw new Error("Recommendation memory failed");
  }

  console.log("\nRECOMMENDATION MEMORY PASSED");

  // Test 2 - Remember second dish
  const second = await chat(
    "What is the price of the second one?",
    token
  );

  if (
    second.data?.dishId !== recommendations[1].dishId ||
    second.data?.price !== recommendations[1].price
  ) {
    throw new Error("Second dish memory failed");
  }

  console.log("\nSECOND DISH MEMORY PASSED");

  // Test 3 - Remember first dish
  const first = await chat(
    "Tell me about the first one",
    token
  );

  if (
    first.data?.dishId !== recommendations[0].dishId
  ) {
    throw new Error("First dish memory failed");
  }

  console.log("\nFIRST DISH MEMORY PASSED");

  // Test 4 - Remember third dish delivery time
  const third = await chat(
    "How long will the third one take?",
    token
  );

  if (
    third.data?.dishId !== recommendations[2].dishId ||
    third.data?.eta !== recommendations[2].eta
  ) {
    throw new Error("Delivery time memory failed");
  }

  console.log("\nDELIVERY TIME MEMORY PASSED");

  // Test 5 - Remember selected dish
  const selected = getSelectedDish(token);

  if (
    selected?.dishId !== recommendations[2].dishId
  ) {
    throw new Error("Selected dish memory failed");
  }

  const rating = await chat(
    "What is its rating?",
    token
  );

  if (
    rating.data?.dishId !== selected.dishId ||
    rating.data?.rating !== selected.rating
  ) {
    throw new Error("Selected dish rating failed");
  }

  console.log("\nSELECTED DISH MEMORY PASSED");

  // Test 6 - Previous recommendations
  const previous = await chat(
    "Show me the previous recommendations",
    token
  );

  if (
    previous.toolUsed !== "conversation_memory" ||
    !Array.isArray(previous.data) ||
    previous.data.length !== recommendations.length
  ) {
    throw new Error("Previous recommendations failed");
  }

  console.log("\nPREVIOUS RECOMMENDATIONS PASSED");

  // Test 7 - Remember restaurant
  const menu = await chat(
    "Show me the menu of that restaurant",
    token
  );

  if (
    menu.toolUsed !== "get_menu" ||
    menu.data?.restaurant?.id !== selected.restaurantId
  ) {
    throw new Error("Restaurant memory failed");
  }

  console.log("\nRESTAURANT MEMORY PASSED");

  // Test 8 - User memory isolation
  const tokenB = await createToken();

  if (tokenB === token) {
    throw new Error("Expected separate evaluation tokens");
  }

  const userBMemory = getRecommendations(tokenB);

  if (userBMemory.length !== 0) {
    throw new Error("Memory isolation failed");
  }

  if (getRecommendations(token).length === 0) {
    throw new Error("Original memory unexpectedly cleared");
  }

  console.log("\nUSER MEMORY ISOLATION PASSED");

  // Test 9 - Clear conversation memory
  clearConversationMemory(token);

  if (
    getRecommendations(token).length !== 0 ||
    getSelectedDish(token) !== null
  ) {
    throw new Error("Memory clearing failed");
  }

  console.log("MEMORY CLEARING PASSED");

  console.log("\n=================================");
  console.log("ALL CONVERSATION MEMORY TESTS PASSED");
  console.log("=================================");

} catch (error) {

  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
}
