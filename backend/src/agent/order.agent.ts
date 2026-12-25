import { createHash } from "node:crypto";

import { z } from "zod";

import {
  createAgentMCPClient,
  MCPClientError
} from "./mcp.client.js";

import {
  saveLastOrder
} from "./memory.service.js";

// ========================================
// ORDER PREVIEW VALIDATION
// ========================================

const previewSchema = z.object({
  success: z.literal(true),

  confirmationId: z.string()
    .regex(/^[a-f0-9]{64}$/),

  expiresAt: z.string().datetime(),

  restaurantId: z.string(),

  restaurantName: z.string().optional(),

  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      price: z.number(),
      quantity: z.number(),
      subtotal: z.number()
    })
  ),

  totalItems: z.number(),

  totalPrice: z.number(),

  budget: z.number(),

  exceedsBudget: z.boolean(),

  requiresExtraConfirmation: z.boolean(),

  etaMinutes: z.number(),

  deliveryAddress: z.string(),

  warnings: z.array(z.string())
});

// ========================================
// ORDER RESULT VALIDATION
// ========================================

const placedOrderSchema = z.object({
  success: z.literal(true),

  orderId: z.string(),

  restaurantName: z.string().optional(),

  totalItems: z.number(),

  totalPrice: z.number(),

  status: z.string(),

  etaMinutes: z.number(),

  estimatedDeliveryAt: z.string().datetime(),

  requiresExtraConfirmation: z.literal(false)
});

// ========================================
// EXTRA CONFIRMATION VALIDATION
// ========================================

const extraConfirmationSchema = z.object({
  success: z.literal(false),

  requiresExtraConfirmation: z.literal(true),

  confirmationId: z.string()
    .regex(/^[a-f0-9]{64}$/),

  totalPrice: z.number(),

  expiresAt: z.string().datetime(),

  message: z.string()
});

// ========================================
// CHECKOUT SESSION MANAGEMENT
// ========================================

interface CheckoutSession {
  confirmationId: string;
  totalPrice: number;
  budget: number;
  exceedsBudget: boolean;
  budgetApproved: boolean;
  requiresExtraConfirmation: boolean;
  expiresAt: number;
  stage: "PREVIEW" | "EXTRA_CONFIRMATION";
}

// Store pending confirmations separately
const checkoutSessions =
  new Map<string, CheckoutSession>();

const MAX_CHECKOUT_SESSIONS = 1000;

// Prevent simultaneous checkout requests
const activeRequests = new Set<string>();

// Generate session key without storing raw tokens
function getSessionKey(token: string): string {

  if (!token || !token.trim()) {
    throw new Error("Authentication required");
  }

  return createHash("sha256")
    .update(token.trim())
    .digest("hex");
}

// Remove expired checkout sessions
function cleanupExpiredCheckouts(): void {

  const now = Date.now();

  for (const [key, session] of checkoutSessions) {

    if (session.expiresAt <= now) {
      checkoutSessions.delete(key);
    }
  }
}

// Clear pending checkout
export function clearPendingCheckout(
  token: string
): void {

  const key = getSessionKey(token);

  checkoutSessions.delete(key);
}

// Save checkout session
function saveCheckout(
  key: string,
  session: CheckoutSession
): void {

  cleanupExpiredCheckouts();

  if (
    !checkoutSessions.has(key) &&
    checkoutSessions.size >= MAX_CHECKOUT_SESSIONS
  ) {

    const oldestKey =
      checkoutSessions.keys().next().value;

    if (oldestKey !== undefined) {
      checkoutSessions.delete(oldestKey);
    }
  }

  checkoutSessions.set(key, session);
}

// ========================================
// FORMAT ORDER PREVIEW
// ========================================

function formatOrderPreview(
  preview: z.infer<typeof previewSchema>
): string {

  let message = "Here is your order summary:\n\n";

  message +=
    `Restaurant: ${preview.restaurantName ?? "Unknown"}\n\n`;

  preview.items.forEach((item, index) => {

    message +=
      `${index + 1}. ${item.name}\n`;

    message +=
      `Quantity: ${item.quantity}\n`;

    message +=
      `Subtotal: ₹${item.subtotal}\n\n`;
  });

  message +=
    `Total items: ${preview.totalItems}\n`;

  message +=
    `Total amount: ₹${preview.totalPrice}\n`;

  message +=
    `Your budget: ₹${preview.budget}\n`;

  message +=
    `Delivery address: ${preview.deliveryAddress}\n`;

  message +=
    `Estimated delivery: ${preview.etaMinutes} minutes\n`;

  // Budget warning
  if (preview.exceedsBudget) {

    const excess =
      preview.totalPrice - preview.budget;

    message +=
      `\n⚠️ Your order exceeds your budget by ₹${excess}.\n`;
  }

  // High-value warning
  if (preview.requiresExtraConfirmation) {

    message +=
      "\n⚠️ Orders above ₹2000 require a separate " +
      "second confirmation.\n";
  }

  message +=
    "\nThis order preview expires in 5 minutes.\n";

  if (preview.exceedsBudget) {

    message +=
      "\nTo proceed, reply:\n" +
      "I approve the budget and confirm the order";

  } else {

    message +=
      "\nTo proceed, reply:\n" +
      "Confirm order";
  }

  message +=
    "\n\nReply 'Cancel checkout' to stop.";

  return message;
}

// ========================================
// DETECT CHECKOUT REQUESTS
// ========================================

function isCheckoutRequest(text: string): boolean {

  return /^(?:please\s+)?(?:place my order|place the order|place order|checkout|check out|proceed to checkout|preview order|preview my order|show order summary|show my order summary|order now)$/.test(
    text
  );
}

// Detect explicit order confirmation
function isOrderConfirmation(text: string): boolean {

  return /^(?:confirm order|confirm my order|confirm the order|i confirm my order|i confirm the order|yes confirm my order|yes confirm order)$/.test(
    text
  );
}

// Detect explicit budget approval
function isBudgetApproval(text: string): boolean {

  return /^(?:i approve the budget and confirm the order|approve budget and confirm order|i approve the extra amount and confirm my order|i approve the budget and confirm my order)$/.test(
    text
  );
}

// Detect separate high-value confirmation
function isExtraConfirmation(text: string): boolean {

  return /^(?:confirm again|i confirm again|confirm high value order|i confirm the high value order|yes confirm again)$/.test(
    text
  );
}

// Detect checkout cancellation
function isCancelCheckout(text: string): boolean {

  return /^(?:cancel checkout|stop checkout|cancel preview|do not place the order|don't place the order|do not place my order|don't place my order)$/.test(
    text
  );
}

// ========================================
// MAIN ORDER AGENT
// ========================================

export async function handleOrderRequest(
  message: string,
  token: string
) {

  const text = message
    .toLowerCase()
    .trim()
    .replace(/[.!]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  const checkoutRequest = isCheckoutRequest(text);

  const orderConfirmation = isOrderConfirmation(text);

  const budgetApproval = isBudgetApproval(text);

  const extraConfirmation = isExtraConfirmation(text);

  const cancelCheckout = isCancelCheckout(text);

  const key = getSessionKey(token);

  const existingSession = checkoutSessions.get(key);

  // Handle simple rejection during checkout
  const rejection =
    existingSession !== undefined &&
    /^(?:no|no thanks|stop|never mind|nevermind)$/.test(
      text
    );

  // Ignore unrelated messages
  if (
    !checkoutRequest &&
    !orderConfirmation &&
    !budgetApproval &&
    !extraConfirmation &&
    !cancelCheckout &&
    !rejection
  ) {
    return null;
  }

  // Prevent concurrent checkout operations
  if (activeRequests.has(key)) {

    return {
      success: false,

      message:
        "Your previous checkout request is still processing.",

      toolUsed: null
    };
  }

  activeRequests.add(key);

  let client:
    Awaited<ReturnType<typeof createAgentMCPClient>>
    | undefined;

  let placementAttempted = false;

  try {

    // Authenticate through MCP
    client = await createAgentMCPClient(token);

    // ========================================
    // CANCEL PENDING CHECKOUT
    // ========================================

    if (cancelCheckout || rejection) {

      checkoutSessions.delete(key);

      return {
        success: true,

        message:
          "Checkout stopped. Your cart remains unchanged.",

        toolUsed: "checkout_cancelled"
      };
    }

    // ========================================
    // GENERATE ORDER PREVIEW
    // ========================================

    if (checkoutRequest) {

      checkoutSessions.delete(key);

      const response = await client.executeTool(
        "preview_order",
        {}
      );

      const preview = previewSchema.parse(response);

      const expiry = Date.parse(preview.expiresAt);

      if (
        !Number.isFinite(expiry) ||
        expiry <= Date.now()
      ) {

        return {
          success: false,

          message:
            "The order preview has expired. Please try again.",

          toolUsed: "preview_order"
        };
      }

      // Save confirmation internally
      saveCheckout(key, {
        confirmationId: preview.confirmationId,

        totalPrice: preview.totalPrice,

        budget: preview.budget,

        exceedsBudget: preview.exceedsBudget,

        budgetApproved: false,

        requiresExtraConfirmation:
          preview.requiresExtraConfirmation,

        expiresAt: expiry,

        stage: "PREVIEW"
      });

      // Do not expose confirmation IDs to the chat
      return {
        success: true,

        message: formatOrderPreview(preview),

        toolUsed: "preview_order",

        data: {
          restaurantName: preview.restaurantName,
          totalItems: preview.totalItems,
          totalPrice: preview.totalPrice,
          budget: preview.budget,
          exceedsBudget: preview.exceedsBudget,
          requiresExtraConfirmation:
            preview.requiresExtraConfirmation,
          etaMinutes: preview.etaMinutes
        }
      };
    }

    // ========================================
    // VALIDATE PENDING CHECKOUT
    // ========================================

    const session = checkoutSessions.get(key);

    if (!session) {

      return {
        success: false,

        message:
          "There is no pending order confirmation. " +
          "Please say 'Place my order' to review your cart.",

        toolUsed: null
      };
    }

    // Expiry protection
    if (Date.now() >= session.expiresAt) {

      checkoutSessions.delete(key);

      return {
        success: false,

        message:
          "Your order confirmation has expired. " +
          "Please preview your order again.",

        toolUsed: null
      };
    }

    // ========================================
    // BUDGET APPROVAL PROTECTION
    // ========================================

    if (
      session.stage === "PREVIEW" &&
      session.exceedsBudget &&
      !budgetApproval
    ) {

      const excess =
        session.totalPrice - session.budget;

      return {
        success: false,

        message:
          `Your order exceeds your budget by ₹${excess}. ` +
          "Please explicitly reply: " +
          "'I approve the budget and confirm the order'.",

        toolUsed: null
      };
    }

    // ========================================
    // PREVENT PREMATURE EXTRA CONFIRMATION
    // ========================================

    if (
      session.stage === "PREVIEW" &&
      extraConfirmation
    ) {

      return {
        success: false,

        message:
          "Please complete the first order confirmation.",

        toolUsed: null
      };
    }

    // ========================================
    // REQUIRE SECOND CONFIRMATION
    // ========================================

    if (
      session.stage === "EXTRA_CONFIRMATION" &&
      !extraConfirmation
    ) {

      return {
        success: false,

        message:
          `Your order total is ₹${session.totalPrice}. ` +
          "A separate second confirmation is required. " +
          "Please reply 'Confirm again'.",

        toolUsed: null
      };
    }

    // ========================================
    // VALIDATE EXPLICIT USER APPROVAL
    // ========================================

    const approved =
      session.stage === "EXTRA_CONFIRMATION"
        ? extraConfirmation
        : orderConfirmation || budgetApproval;

    if (!approved) {

      return {
        success: false,

        message:
          "Explicit order confirmation is required.",

        toolUsed: null
      };
    }

    // ========================================
    // EXECUTE PLACE ORDER MCP TOOL
    // ========================================

    placementAttempted = true;

    const response = await client.executeTool(
      "place_order",
      {
        confirmationId: session.confirmationId,

        confirmed: true,

        budgetApproved:
          session.budgetApproved || budgetApproval,

        extraConfirmed:
          session.stage === "EXTRA_CONFIRMATION" &&
          extraConfirmation
      }
    );

    // ========================================
    // HANDLE HIGH-VALUE ORDERS
    // ========================================

    if (extraConfirmationSchema.safeParse(response).success) {

      const extra =
        extraConfirmationSchema.parse(response);

      if (
        extra.totalPrice !== session.totalPrice ||
        extra.confirmationId === session.confirmationId ||
        Date.parse(extra.expiresAt) <= Date.now()
      ) {

        checkoutSessions.delete(key);

        return {
          success: false,

          message:
            "The confirmation details are no longer valid. " +
            "Please check your order history before retrying.",

          toolUsed: "place_order"
        };
      }

      // Save the new confirmation ID
      saveCheckout(key, {
        ...session,

        confirmationId: extra.confirmationId,

        budgetApproved:
          session.budgetApproved || budgetApproval,

        expiresAt: Date.parse(extra.expiresAt),

        stage: "EXTRA_CONFIRMATION"
      });

      return {
        success: true,

        message:
          `Your order total is ₹${extra.totalPrice}.\n\n` +
          "This is a high-value order requiring " +
          "additional confirmation.\n\n" +
          "Your order has not been placed yet.\n\n" +
          "Reply 'Confirm again' to proceed or " +
          "'Cancel checkout' to stop.",

        toolUsed: "place_order",

        data: {
          requiresExtraConfirmation: true,
          totalPrice: extra.totalPrice,
          orderPlaced: false
        }
      };
    }

    // ========================================
    // SUCCESSFUL ORDER PLACEMENT
    // ========================================

    const order = placedOrderSchema.parse(response);

    checkoutSessions.delete(key);

    // Remember order for future tracking
    saveLastOrder(token, order.orderId);

    let reply = "Your order has been placed successfully!\n\n";

    reply += `Order ID: ${order.orderId}\n`;

    reply +=
      `Restaurant: ${order.restaurantName ?? "Unknown"}\n`;

    reply += `Total items: ${order.totalItems}\n`;

    reply += `Total price: ₹${order.totalPrice}\n`;

    reply += `Status: ${order.status}\n`;

    reply +=
      `Estimated delivery: ${order.etaMinutes} minutes\n`;

    return {
      success: true,

      message: reply,

      toolUsed: "place_order",

      data: order
    };

  } catch (error) {

    if (placementAttempted) {
      checkoutSessions.delete(key);
    }

    return {
      success: false,

      message:
        error instanceof MCPClientError
          ? error.message
          : placementAttempted
            ? "Order outcome uncertain. Check order history before retrying."
            : "Unable to process checkout. Please try again.",

      toolUsed:
        placementAttempted
          ? "place_order"
          : "preview_order"
    };

  } finally {

    activeRequests.delete(key);

    if (client) {
      await client.close().catch(() => {});
    }
  }
}

// ========================================
// AUTOMATIC MEMORY CLEANUP
// ========================================

const cleanupTimer = setInterval(
  cleanupExpiredCheckouts,
  60 * 1000
);

cleanupTimer.unref();