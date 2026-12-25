import "dotenv/config";

import {
  createAgentMCPClient
} from "./src/agent/mcp.client.ts";

const port = Number(process.env.PORT) || 5000;

const base = `http://127.0.0.1:${port}`;

let agent;

try {

  console.log("STARTING AI AGENT CLIENT TEST");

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

  // Connect agent to MCP server
  agent = await createAgentMCPClient(token);

  console.log("AGENT MCP CONNECTION PASSED");

  // Discover tools
  const tools = agent.getTools();

  console.log("\nAVAILABLE AI AGENT TOOLS");

  console.table(
    tools.map((tool, index) => ({
      Number: index + 1,
      Tool: tool.name
    }))
  );

  if (tools.length !== 8) {
    throw new Error("Expected 8 MCP tools");
  }

  console.log("ALL 8 TOOLS DISCOVERED");

  // Restaurant search
  const search = await agent.executeTool(
    "search_restaurants",
    {
      query: "biryani",
      maxPrice: 500,
      vegOnly: true
    }
  );

  console.log("\nRESTAURANT SEARCH");

  console.log("Total restaurants:", search.total);

  if (!search.restaurants?.length) {
    throw new Error("No restaurants found");
  }

  console.table(
    search.restaurants.map(r => ({
      ID: r.id,
      Name: r.name,
      Rating: r.rating,
      Price: r.minimum_price,
      ETA: r.minimum_eta
    }))
  );

  console.log("AGENT RESTAURANT SEARCH PASSED");

  // Menu retrieval
  const restaurantId = search.restaurants[0].id;

  const menu = await agent.executeTool(
    "get_menu",
    {
      restaurantId
    }
  );

  console.log("\nRESTAURANT MENU");
  console.log("Restaurant:", menu.restaurant.name);
  console.log("Total dishes:", menu.totalDishes);

  if (!menu.menu?.length) {
    throw new Error("Menu retrieval failed");
  }

  console.table(
    menu.menu.map(d => ({
      ID: d.id,
      Dish: d.name,
      Price: d.price,
      Type: d.veg_type,
      ETA: d.eta_minutes
    }))
  );

  console.log("AGENT MENU RETRIEVAL PASSED");

  // Cart retrieval
  const cart = await agent.executeTool(
    "view_cart",
    {}
  );

  console.log("\nCART DETAILS");
  console.log("Total items:", cart.totalItems);
  console.log("Total price:", cart.totalPrice);
  console.log("Budget:", cart.budget);

  if (
    cart.totalItems !== 0 ||
    cart.budget !== 500
  ) {
    throw new Error("Cart validation failed");
  }

  console.log("AGENT CART RETRIEVAL PASSED");

  // Tool allowlist protection
  let blocked = false;

  try {
    await agent.executeTool(
      "unknown_tool",
      {}
    );
  } catch (error) {
    if (
      error.message === "Unauthorized tool requested"
    ) {
      blocked = true;
    }
  }

  if (!blocked) {
    throw new Error("Tool allowlist failed");
  }

  console.log("UNAUTHORIZED TOOL BLOCKED PASSED");

  console.log("\n=================================");
  console.log("ALL AI AGENT MCP CLIENT TESTS PASSED");
  console.log("=================================");

} catch (error) {

  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;

} finally {

  if (agent) {
    await agent.close();
  }
}
