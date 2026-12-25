import "dotenv/config";

import {
  generateAgentResponse
} from "./src/agent/response.service.ts";

const port = Number(process.env.PORT) || 5000;

const base = `http://127.0.0.1:${port}`;

try {

  console.log("STARTING TWIGGY GENIE CHAT TEST");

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

  // Conversation 1
  const message1 =
    "Find vegetarian biryani in Hyderabad costing " +
    "at most 300 rupees. I am allergic to peanuts.";

  console.log("\n=================================");
  console.log("USER:", message1);
  console.log("=================================");

  const result1 = await generateAgentResponse(
    message1,
    token
  );

  console.log("\nTWIGGY GENIE:\n");
  console.log(result1.message);

  if (
    !result1.success ||
    result1.toolUsed !== "search_restaurants" ||
    !result1.data?.restaurants?.length
  ) {
    throw new Error("Restaurant conversation failed");
  }

  const dishes = result1.data.restaurants.flatMap(
    r => r.matching_dishes
  );

  if (
    !dishes.length ||
    !dishes.every(d =>
      d.price <= 300 &&
      d.veg_type === "veg" &&
      !d.allergens.some(a =>
        ["peanut", "peanuts", "groundnut", "groundnuts"]
          .includes(a.trim().toLowerCase())
      )
    )
  ) {
    throw new Error("Food preference validation failed");
  }

  console.log("\nFOOD RECOMMENDATION PASSED");

  // Conversation 2
  const message2 =
    "Show me the menu of restaurant R076";

  console.log("\n=================================");
  console.log("USER:", message2);
  console.log("=================================");

  const result2 = await generateAgentResponse(
    message2,
    token
  );

  console.log("\nTWIGGY GENIE:\n");
  console.log(result2.message);

  if (
    !result2.success ||
    result2.toolUsed !== "get_menu" ||
    result2.data?.restaurant?.id !== "R076" ||
    !result2.data?.menu?.length
  ) {
    throw new Error("Menu conversation failed");
  }

  console.log("\nMENU CONVERSATION PASSED");

  // Conversation 3
  const message3 = "What is in my shopping cart?";

  console.log("\n=================================");
  console.log("USER:", message3);
  console.log("=================================");

  const result3 = await generateAgentResponse(
    message3,
    token
  );

  console.log("\nTWIGGY GENIE:\n");
  console.log(result3.message);

  if (
    !result3.success ||
    result3.toolUsed !== "view_cart" ||
    result3.data?.totalItems !== 0
  ) {
    throw new Error("Cart conversation failed");
  }

  console.log("\nCART CONVERSATION PASSED");

  console.log("\n=================================");
  console.log("ALL AI CONVERSATION TESTS PASSED");
  console.log("=================================");

} catch (error) {

  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
}
