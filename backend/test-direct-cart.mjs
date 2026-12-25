import "dotenv/config";

import {
  generateAgentResponse
} from "./src/agent/response.service.ts";

const port = Number(process.env.PORT) || 5000;

const base = `http://127.0.0.1:${port}`;

try {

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

  // Disable Gemini only inside this test process
  delete process.env.GEMINI_API_KEY;

  const messages = [
    "Show my cart",
    "View my cart",
    "What's in my cart?",
    "How much is my total?"
  ];

  for (const message of messages) {

    console.log("\nUSER:", message);

    const start = Date.now();

    const result = await generateAgentResponse(
      message,
      token
    );

    const duration = Date.now() - start;

    console.log("TWIGGY GENIE:", result.message);
    console.log("Response time:", duration, "ms");

    if (
      !result.success ||
      result.toolUsed !== "view_cart" ||
      result.data?.totalItems !== 0 ||
      result.data?.totalPrice !== 0
    ) {
      throw new Error("Direct cart retrieval failed");
    }

    console.log("PASSED");
  }

  console.log("\n=================================");
  console.log("ALL DIRECT CART TESTS PASSED");
  console.log("=================================");

} catch (error) {
  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
}
