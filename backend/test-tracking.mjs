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

const rl = createInterface({
  input: process.stdin,
  output: process.stdout
});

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

try {
  await client.connect(transport);

  console.log("MCP CONNECTED SUCCESSFULLY");

  // Test 1 - Verify all eight MCP tools
  const tools = await client.listTools();

  console.log("\nAVAILABLE MCP TOOLS");

  const expectedTools = [
    "search_restaurants",
    "get_menu",
    "view_cart",
    "add_to_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order"
  ];

  for (const tool of tools.tools) {
    console.log(tool.name);
  }

  console.log("Total tools:", tools.tools.length);

  if (
    tools.tools.length !== 8 ||
    !expectedTools.every(name =>
      tools.tools.some(tool => tool.name === name)
    )
  ) {
    throw new Error("MCP tool registration failed");
  }

  console.log("ALL 8 MCP TOOLS REGISTERED");

  // Verify fresh cart
  const initial = await callTool("view_cart", {});

  if (initial.totalItems !== 0) {
    throw new Error("Expected empty evaluation cart");
  }

  // Test 2 - Add dish
  await callTool("add_to_cart", {
    dishId: "D1885",
    quantity: 1
  });

  console.log("\nADD TO CART PASSED");

  // Test 3 - Preview order
  const preview = await callTool("preview_order", {});

  console.log("\nORDER PREVIEW");

  console.log("Restaurant:", preview.restaurantName);
  console.log("Dish:", preview.items[0].name);
  console.log("Quantity:", preview.totalItems);
  console.log("Total price:", preview.totalPrice);
  console.log("ETA:", preview.etaMinutes);

  if (
    preview.totalPrice !== 286 ||
    preview.totalItems !== 1 ||
    preview.exceedsBudget ||
    preview.requiresExtraConfirmation
  ) {
    throw new Error("Unexpected order preview");
  }

  console.log("ORDER PREVIEW PASSED");

  // Explicit test approval
  const answer = await rl.question(
    "Type YES to place and immediately cancel this simulated Rs.286 order: "
  );

  if (answer.trim() !== "YES") {
    throw new Error("Test cancelled by user");
  }

  // Test 4 - Place order
  const order = await callTool("place_order", {
    confirmationId: preview.confirmationId,
    confirmed: true
  });

  if (!order.success || !order.orderId) {
    throw new Error("Order placement failed");
  }

  console.log("\nORDER PLACED SUCCESSFULLY");
  console.log("Order ID:", order.orderId);
  console.log("Status:", order.status);

  // Test 5 - Track order
  const tracking = await callTool("track_order", {
    orderId: order.orderId
  });

  console.log("\nORDER TRACKING");

  console.log("Order ID:", tracking.orderId);
  console.log("Restaurant:", tracking.restaurantName);
  console.log("Status:", tracking.status);
  console.log("Total price:", tracking.totalPrice);
  console.log("ETA:", tracking.etaMinutes);

  console.log(
    "Remaining seconds:",
    tracking.simulatedRemainingSeconds
  );

  console.table(tracking.statusHistory);

  if (
    tracking.orderId !== order.orderId ||
    tracking.totalPrice !== 286 ||
    !["PLACED", "ACCEPTED"].includes(tracking.status) ||
    tracking.statusHistory[0]?.status !== "PLACED"
  ) {
    throw new Error("Order tracking validation failed");
  }

  console.log("TRACK ORDER PASSED");

  // Test 6 - Cancel order
  const cancellation = await callTool("cancel_order", {
    orderId: order.orderId,
    reason: "MCP cancellation test"
  });

  console.log("\nORDER CANCELLATION");

  console.log("Order ID:", cancellation.orderId);
  console.log("Status:", cancellation.status);
  console.log("Message:", cancellation.message);

  console.log(
    "Reason:",
    cancellation.cancellationReason
  );

  if (
    !cancellation.success ||
    cancellation.status !== "CANCELLED" ||
    cancellation.orderId !== order.orderId ||
    cancellation.cancellationReason !== "MCP cancellation test"
  ) {
    throw new Error("Cancellation failed");
  }

  console.log("CANCEL ORDER PASSED");

  // Test 7 - Track cancelled order
  const cancelledTracking = await callTool(
    "track_order",
    {
      orderId: order.orderId
    }
  );

  console.log("\nFINAL ORDER STATUS HISTORY");

  console.table(cancelledTracking.statusHistory);

  if (
    cancelledTracking.status !== "CANCELLED" ||
    cancelledTracking.simulatedRemainingSeconds !== 0 ||
    !cancelledTracking.cancelledAt ||
    cancelledTracking.statusHistory.at(-1)?.status
      !== "CANCELLED"
  ) {
    throw new Error("Cancelled order tracking failed");
  }

  console.log("CANCELLED ORDER TRACKING PASSED");

  // Test 8 - Duplicate cancellation protection
  const duplicate = await client.callTool({
    name: "cancel_order",
    arguments: {
      orderId: order.orderId,
      reason: "Duplicate cancellation test"
    }
  });

  if (
    !duplicate.isError ||
    !/cannot cancel|no longer eligible/i.test(
      duplicate.content[0]?.text ?? ""
    )
  ) {
    throw new Error("Duplicate cancellation protection failed");
  }

  console.log("DUPLICATE CANCELLATION BLOCKED PASSED");

  console.log("\n=================================");
  console.log("ALL 8 MCP TOOLS REGISTERED");
  console.log("TRACKING AND CANCELLATION PASSED");
  console.log("=================================");

} catch (error) {
  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await client.close();
}
