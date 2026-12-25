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

  const initial = await callTool("view_cart", {});

  if (initial.totalItems !== 0) {
    throw new Error("Expected an empty evaluation cart");
  }

  // Add 10 dishes
  await callTool("add_to_cart", {
    dishId: "D1885",
    quantity: 10
  });

  // Generate preview
  const preview = await callTool("preview_order", {});

  console.log("\nHIGH VALUE ORDER PREVIEW");

  console.log("Restaurant:", preview.restaurantName);
  console.log("Dish:", preview.items[0].name);
  console.log("Quantity:", preview.totalItems);
  console.log("Total price:", preview.totalPrice);
  console.log("Budget:", preview.budget);
  console.log("Budget exceeded:", preview.exceedsBudget);
  console.log(
    "Extra confirmation:",
    preview.requiresExtraConfirmation
  );

  if (
    preview.totalPrice !== 2860 ||
    preview.totalItems !== 10 ||
    !preview.exceedsBudget ||
    !preview.requiresExtraConfirmation
  ) {
    throw new Error("High value preview failed");
  }

  console.log("HIGH VALUE PREVIEW PASSED");

  // Verify budget protection
  const blocked = await client.callTool({
    name: "place_order",
    arguments: {
      confirmationId: preview.confirmationId,
      confirmed: true,
      budgetApproved: false
    }
  });

  if (
    !blocked.isError ||
    !/budget/i.test(blocked.content[0]?.text ?? "")
  ) {
    throw new Error("Budget protection failed");
  }

  console.log("BUDGET PROTECTION PASSED");

  // First explicit confirmation
  const firstAnswer = await rl.question(
    "Approve simulated Rs.2860 order above budget? Type YES: "
  );

  if (firstAnswer.trim() !== "YES") {
    throw new Error("Order cancelled by user");
  }

  const first = await callTool("place_order", {
    confirmationId: preview.confirmationId,
    confirmed: true,
    budgetApproved: true
  });

  if (
    first.success !== false ||
    first.requiresExtraConfirmation !== true ||
    !first.confirmationId ||
    first.confirmationId === preview.confirmationId ||
    first.orderId
  ) {
    throw new Error("Extra confirmation validation failed");
  }

  console.log("EXTRA CONFIRMATION REQUESTED PASSED");

  // Verify the original confirmation cannot be reused
  const oldId = await client.callTool({
    name: "place_order",
    arguments: {
      confirmationId: preview.confirmationId,
      confirmed: true,
      budgetApproved: true,
      extraConfirmed: true
    }
  });

  if (
    !oldId.isError ||
    !/invalid|expired|used/i.test(
      oldId.content[0]?.text ?? ""
    )
  ) {
    throw new Error("Old confirmation protection failed");
  }

  console.log("OLD CONFIRMATION INVALIDATION PASSED");

  // Verify missing second approval is blocked
  const missing = await client.callTool({
    name: "place_order",
    arguments: {
      confirmationId: first.confirmationId,
      confirmed: true,
      extraConfirmed: false
    }
  });

  if (
    !missing.isError ||
    !/additional confirmation/i.test(
      missing.content[0]?.text ?? ""
    )
  ) {
    throw new Error("Second confirmation protection failed");
  }

  console.log("SECOND CONFIRMATION PROTECTION PASSED");

  // Second explicit confirmation
  const secondAnswer = await rl.question(
    "Confirm again to place simulated Rs.2860 order? Type YES: "
  );

  if (secondAnswer.trim() !== "YES") {
    throw new Error("Order cancelled by user");
  }

  const order = await callTool("place_order", {
    confirmationId: first.confirmationId,
    confirmed: true,
    budgetApproved: true,
    extraConfirmed: true
  });

  if (
    !order.success ||
    !order.orderId ||
    order.totalPrice !== 2860 ||
    order.status !== "PLACED"
  ) {
    throw new Error("Double confirmation failed");
  }

  console.log("\nORDER DETAILS");

  console.log("Order ID:", order.orderId);
  console.log("Restaurant:", order.restaurantName);
  console.log("Total price:", order.totalPrice);
  console.log("Status:", order.status);

  console.log("DOUBLE CONFIRMATION PASSED");

  const cart = await callTool("view_cart", {});

  if (
    cart.totalItems !== 0 ||
    cart.totalPrice !== 0
  ) {
    throw new Error("Cart clearing failed");
  }

  console.log("CART CLEARING PASSED");

  console.log("\nALL HIGH VALUE MCP TESTS PASSED");

} catch (error) {
  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await client.close();
}
