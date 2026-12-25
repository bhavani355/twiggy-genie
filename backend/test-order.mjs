import {
  Client,
  StreamableHTTPClientTransport
} from "@modelcontextprotocol/client";

import { createInterface } from "node:readline/promises";

const base = "http://localhost:5000";

const response = await fetch(`${base}/api/eval/token`, {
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
});

if (!response.ok) {
  throw new Error("Token generation failed");
}

const { token } = await response.json();

if (!token) {
  throw new Error("Token missing");
}

const client = new Client({
  name: "twiggy-test-client",
  version: "1.0.0"
});

const transport = new StreamableHTTPClientTransport(
  new URL(`${base}/mcp`),
  {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  }
);

async function callTool(name, args) {
  const result = await client.callTool({
    name,
    arguments: args
  });

  if (result.isError || !result.structuredContent) {
    throw new Error(
      result.content?.[0]?.text || `${name} failed`
    );
  }

  return result.structuredContent;
}

const rl = createInterface({
  input: process.stdin,
  output: process.stdout
});

try {
  await client.connect(transport);

  console.log("MCP CONNECTED SUCCESSFULLY");

  const tools = await client.listTools();

  console.log("\nAVAILABLE MCP TOOLS");
  console.log("Total tools:", tools.tools.length);

  for (const tool of tools.tools) {
    console.log(tool.name);
  }

  // Test 1 - Empty cart protection
  console.log("\nTEST 1 - EMPTY CART");

  const empty = await client.callTool({
    name: "preview_order",
    arguments: {}
  });

  if (
    !empty.isError ||
    !empty.content[0]?.text?.includes("empty cart")
  ) {
    throw new Error("Empty cart protection failed");
  }

  console.log("EMPTY CART PROTECTION PASSED");

  // Test 2 - Add dish
  const cart = await callTool("add_to_cart", {
    dishId: "D1885",
    quantity: 1
  });

  console.log("\nTEST 2 - ADD DISH");

  console.log("Dish:", cart.items[0].name);
  console.log("Quantity:", cart.totalItems);
  console.log("Price:", cart.totalPrice);

  if (cart.totalPrice !== 286) {
    throw new Error("Unexpected cart price");
  }

  console.log("ADD TO CART PASSED");

  // Test 3 - Preview order
  const preview = await callTool("preview_order", {});

  console.log("\nTEST 3 - ORDER PREVIEW");

  console.log("Restaurant:", preview.restaurantName);
  console.log("Dish:", preview.items[0].name);
  console.log("Quantity:", preview.totalItems);
  console.log("Total price:", preview.totalPrice);
  console.log("Budget:", preview.budget);
  console.log("ETA:", preview.etaMinutes);
  console.log("Budget exceeded:", preview.exceedsBudget);
  console.log(
    "Extra confirmation:",
    preview.requiresExtraConfirmation
  );

  if (
    !preview.success ||
    !/^[a-f0-9]{64}$/.test(preview.confirmationId) ||
    preview.totalPrice !== 286 ||
    preview.exceedsBudget ||
    preview.requiresExtraConfirmation
  ) {
    throw new Error("Preview validation failed");
  }

  const expiry = Date.parse(preview.expiresAt);

  if (
    !Number.isFinite(expiry) ||
    expiry <= Date.now()
  ) {
    throw new Error("Invalid confirmation expiry");
  }

  console.log("ORDER PREVIEW PASSED");

  // Test 4 - Reject missing confirmation
  console.log("\nTEST 4 - CONFIRMATION PROTECTION");

  const rejected = await client.callTool({
    name: "place_order",
    arguments: {
      confirmationId: preview.confirmationId,
      confirmed: false
    }
  });

  if (
    !rejected.isError ||
    !rejected.content[0]?.text?.includes(
      "Explicit order confirmation"
    )
  ) {
    throw new Error("Confirmation protection failed");
  }

  console.log("UNCONFIRMED ORDER BLOCKED PASSED");

  // Test 5 - Explicit user approval
  console.log("\nTEST 5 - PLACE ORDER");

  const answer = await rl.question(
    "Type YES to place the simulated Rs.286 order: "
  );

  if (answer.trim() !== "YES") {
    throw new Error("Order placement cancelled by user");
  }

  const order = await callTool("place_order", {
    confirmationId: preview.confirmationId,
    confirmed: true
  });

  if (
    !order.success ||
    !order.orderId ||
    order.totalPrice !== 286 ||
    order.status !== "PLACED"
  ) {
    throw new Error("Order placement failed");
  }

  console.log("\nORDER DETAILS");

  console.log("Order ID:", order.orderId);
  console.log("Restaurant:", order.restaurantName);
  console.log("Total items:", order.totalItems);
  console.log("Total price:", order.totalPrice);
  console.log("Status:", order.status);
  console.log("ETA:", order.etaMinutes);

  console.log("ORDER PLACEMENT PASSED");

  // Test 6 - Duplicate confirmation protection
  console.log("\nTEST 6 - DUPLICATE PREVENTION");

  const duplicate = await client.callTool({
    name: "place_order",
    arguments: {
      confirmationId: preview.confirmationId,
      confirmed: true
    }
  });

  if (
    !duplicate.isError ||
    !/expired|previously used|already used/i.test(
      duplicate.content[0]?.text ?? ""
    )
  ) {
    throw new Error("Duplicate prevention failed");
  }

  console.log("DUPLICATE ORDER BLOCKED PASSED");

  // Test 7 - Automatic cart clearing
  console.log("\nTEST 7 - CART CLEARING");

  const finalCart = await callTool("view_cart", {});

  console.log("Remaining items:", finalCart.totalItems);
  console.log("Remaining price:", finalCart.totalPrice);

  if (
    finalCart.totalItems !== 0 ||
    finalCart.totalPrice !== 0 ||
    finalCart.items.length !== 0
  ) {
    throw new Error("Cart clearing failed");
  }

  console.log("AUTOMATIC CART CLEARING PASSED");

  console.log("\nALL ORDER MCP TESTS PASSED");

} catch (error) {
  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await client.close();
}
