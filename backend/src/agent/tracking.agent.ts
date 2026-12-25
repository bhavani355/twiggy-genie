import { z } from "zod";

import {
  createAgentMCPClient,
  MCPClientError
} from "./mcp.client.js";

import {
  getLastOrder
} from "./memory.service.js";

// ========================================
// ORDER STATUS SCHEMA
// ========================================

const orderStatusSchema = z.enum([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED"
]);

// ========================================
// TRACKING RESPONSE SCHEMA
// ========================================

const trackingSchema = z.object({
  success: z.literal(true),

  orderId: z.string(),

  restaurantName: z.string(),

  totalPrice: z.number(),

  status: orderStatusSchema,

  etaMinutes: z.number(),

  simulatedRemainingSeconds: z.number(),

  createdAt: z.string().datetime(),

  deliveredAt: z.string()
    .datetime()
    .nullish(),

  cancelledAt: z.string()
    .datetime()
    .nullish(),

  statusHistory: z.array(
    z.object({
      status: orderStatusSchema,
      timestamp: z.string().datetime()
    })
  ),

  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number(),
      subtotal: z.number()
    })
  )
});

// ========================================
// CANCELLATION RESPONSE SCHEMA
// ========================================

const cancellationSchema = z.object({
  success: z.literal(true),

  orderId: z.string(),

  status: z.literal("CANCELLED"),

  message: z.string(),

  cancellationReason: z.string(),

  cancelledAt: z.string().datetime()
});

// ========================================
// ORDER ID DETECTION
// ========================================

const orderIdPattern =
  /\bTWG-[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}\b/i;

// ========================================
// TRACKING REQUEST DETECTION
// ========================================

function isTrackingRequest(
  text: string
): boolean {

  const commands = [
    "track my order",
    "track order",
    "track my last order",
    "where is my order",
    "where's my order",
    "where is my food",
    "where's my food",
    "order status",
    "my order status",
    "show my order status",
    "what is my order status",
    "what's my order status",
    "has my food been delivered",
    "has my order been delivered",
    "is my order delivered",
    "is my order ready",
    "is my food ready",
    "how long will my order take",
    "when will my order arrive",
    "when will my food arrive",
    "show my order",
    "show my last order",
    "delivery status",
    "check my order status",
    "check my delivery status"
  ];

  return commands.includes(text);
}

// ========================================
// CANCELLATION REQUEST DETECTION
// ========================================

function isCancellationRequest(
  text: string
): boolean {

  const commands = [
    "cancel my order",
    "cancel my last order",
    "cancel my recent order",
    "please cancel my order",
    "please cancel my last order",
    "cancel my food order"
  ];

  return commands.includes(text);
}

// ========================================
// HUMAN READABLE ORDER STATUS
// ========================================

function getStatusMessage(
  status: z.infer<typeof orderStatusSchema>
): string {

  switch (status) {

    case "PLACED":
      return "Your order has been placed successfully.";

    case "ACCEPTED":
      return "The restaurant has accepted your order.";

    case "PREPARING":
      return "Your food is being prepared.";

    case "OUT_FOR_DELIVERY":
      return "Your food is out for delivery.";

    case "DELIVERED":
      return "Your order has been delivered successfully.";

    case "CANCELLED":
      return "Your order has been cancelled.";
  }
}

// ========================================
// FORMAT TRACKING RESPONSE
// ========================================

function formatTracking(
  order: z.infer<typeof trackingSchema>
): string {

  let message = getStatusMessage(order.status);

  message += "\n\nOrder details:\n\n";

  message += `Order ID: ${order.orderId}\n`;

  message +=
    `Restaurant: ${order.restaurantName}\n`;

  message +=
    `Total amount: ₹${order.totalPrice}\n`;

  message +=
    `Current status: ${order.status}\n\n`;

  message += "Ordered dishes:\n";

  order.items.forEach((item, index) => {

    message +=
      `${index + 1}. ${item.name} × ${item.quantity}`;

    message += ` — ₹${item.subtotal}\n`;
  });

  if (
    order.status !== "DELIVERED" &&
    order.status !== "CANCELLED"
  ) {

    message +=
      `\nOriginal delivery estimate: ${order.etaMinutes} minutes\n`;

    message +=
      `Simulation time remaining: ` +
      `${order.simulatedRemainingSeconds} seconds\n`;
  }

  if (
    order.status === "DELIVERED" &&
    order.deliveredAt
  ) {

    message +=
      `\nDelivered at: ${
        new Date(order.deliveredAt)
          .toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata"
          })
      }\n`;
  }

  if (
    order.status === "CANCELLED" &&
    order.cancelledAt
  ) {

    message +=
      `\nCancelled at: ${
        new Date(order.cancelledAt)
          .toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata"
          })
      }\n`;
  }

  message += "\nOrder status history:\n";

  order.statusHistory.forEach(entry => {

    const time = new Date(entry.timestamp)
      .toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata"
      });

    message += `${entry.status} — ${time}\n`;
  });

  return message;
}

// ========================================
// MAIN TRACKING AGENT
// ========================================

export async function handleTrackingRequest(
  message: string,
  token: string
) {

  const text = message
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  // Detect explicit order ID
  const orderIdMatch = text.match(orderIdPattern);

  const explicitOrderId =
    orderIdMatch?.[0]?.toUpperCase();

  // Detect tracking with an exact order ID
  const explicitTracking =
    explicitOrderId !== undefined &&
    /^(?:track|track order|show order status for) twg-[a-f0-9-]+$/.test(
      text
    );

  // Detect explicit cancellation with an order ID
  const explicitCancellation =
    explicitOrderId !== undefined &&
    /^(?:cancel|cancel order|please cancel order) twg-[a-f0-9-]+$/.test(
      text
    );

  const trackingRequest =
    isTrackingRequest(text) || explicitTracking;

  const cancellationRequest =
    isCancellationRequest(text) ||
    explicitCancellation;

  // Ignore unrelated requests
  if (!trackingRequest && !cancellationRequest) {
    return null;
  }

  let client:
    Awaited<ReturnType<typeof createAgentMCPClient>>
    | undefined;

  try {

    // Authenticate current user
    client = await createAgentMCPClient(token);

    // Retrieve exact or remembered order ID
    const orderId =
      explicitOrderId ?? getLastOrder(token);

    if (!orderId) {

      return {
        success: false,

        message:
          "I couldn't find a recent order in this conversation. " +
          "Please provide your order ID.",

        toolUsed: null
      };
    }

    // ========================================
    // TRACK ORDER
    // ========================================

    if (trackingRequest) {

      const response = await client.executeTool(
        "track_order",
        {
          orderId
        }
      );

      const order = trackingSchema.parse(response);

      if (order.orderId !== orderId) {
        throw new Error("Order ID mismatch");
      }

      return {
        success: true,

        message: formatTracking(order),

        toolUsed: "track_order",

        data: order
      };
    }

    // ========================================
    // CANCEL ORDER
    // ========================================

    if (cancellationRequest) {

      // Retrieve current order status
      const trackingResponse =
        await client.executeTool(
          "track_order",
          {
            orderId
          }
        );

      const currentOrder =
        trackingSchema.parse(trackingResponse);

      if (currentOrder.orderId !== orderId) {
        throw new Error("Order ID mismatch");
      }

      // Prevent duplicate cancellation
      if (currentOrder.status === "CANCELLED") {

        return {
          success: false,

          message:
            "This order has already been cancelled.",

          toolUsed: "track_order",

          data: currentOrder
        };
      }

      // Prevent cancellation after delivery
      if (currentOrder.status === "DELIVERED") {

        return {
          success: false,

          message:
            "This order has already been delivered " +
            "and cannot be cancelled.",

          toolUsed: "track_order",

          data: currentOrder
        };
      }

      // Check eligible order stages
      if (
        currentOrder.status !== "PLACED" &&
        currentOrder.status !== "ACCEPTED"
      ) {

        return {
          success: false,

          message:
            "Your order can no longer be cancelled. " +
            "Cancellation is available only during " +
            "the first 30 seconds of this simulation.",

          toolUsed: "track_order",

          data: currentOrder
        };
      }

      // Backend performs final eligibility validation
      const response = await client.executeTool(
        "cancel_order",
        {
          orderId,

          reason:
            "Cancellation requested by user through AI assistant"
        }
      );

      const cancellation =
        cancellationSchema.parse(response);

      if (cancellation.orderId !== orderId) {
        throw new Error("Cancellation ID mismatch");
      }

      let reply =
        "Your order has been cancelled successfully.\n\n";

      reply +=
        `Order ID: ${cancellation.orderId}\n`;

      reply +=
        `Restaurant: ${currentOrder.restaurantName}\n`;

      reply +=
        `Order amount: ₹${currentOrder.totalPrice}\n`;

      reply +=
        `Status: ${cancellation.status}\n`;

      return {
        success: true,

        message: reply,

        toolUsed: "cancel_order",

        data: cancellation
      };
    }

    return null;

  } catch (error) {

    return {
      success: false,

      message:
        error instanceof MCPClientError
          ? error.message
          : cancellationRequest
            ? "Cancellation unconfirmed. Please check your order status."
            : "Unable to retrieve order details right now.",

      toolUsed: cancellationRequest
        ? "cancel_order"
        : "track_order"
    };

  } finally {

    if (client) {
      await client.close().catch(() => {});
    }
  }
}