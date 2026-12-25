import "dotenv/config";

import {
  processAIRequest
} from "./src/agent/gemini.service.ts";

import {
  createAgentMCPClient
} from "./src/agent/mcp.client.ts";

const port = Number(process.env.PORT) || 5000;
const base = `http://127.0.0.1:${port}`;

let client;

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

  client = await createAgentMCPClient(token);

  // Test 1 - Direct MCP search
  console.log("\nDIRECT MCP SEARCH");

  const direct = await client.executeTool(
    "search_restaurants",
    {
      query: "biryani",
      maxPrice: 299,
      vegOnly: true,
      excludeAllergens: ["peanut"]
    }
  );

  console.log("Restaurants found:", direct.total);

  console.log(
    "Matching dishes:",
    direct.restaurants.flatMap(
      r => r.matching_dishes
    ).length
  );

  // Test 2 - Gemini generated search
  console.log("\nGEMINI AI SEARCH");

  const result = await processAIRequest(
    "Find vegetarian biryani in Hyderabad under 300 rupees without peanuts",
    token
  );

  console.log("Selected tool:", result.tool);

  console.log("\nAI GENERATED ARGUMENTS:");

  console.log(
    JSON.stringify(result.arguments, null, 2)
  );

  console.log(
    "\nAI restaurants found:",
    result.data?.total
  );

  console.log(
    "AI matching dishes:",
    result.data?.restaurants?.flatMap(
      r => r.matching_dishes
    ).length
  );

  console.log("\nDIAGNOSTIC COMPLETED");

} catch (error) {

  console.error("ERROR:", error.message);
  process.exitCode = 1;

} finally {

  if (client) {
    await client.close();
  }
}
