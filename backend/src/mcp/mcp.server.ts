import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import {
  addToCart,
  updateCartItem,
  swapCartItem,
  viewCart,
  CartError
} from "../services/cart.service.js";

import {
  previewOrder
} from "../services/confirmation.service.js";

import {
  placeOrder
} from "../services/order.service.js";

import {
  trackOrder,
  cancelOrder
} from "../services/tracking.service.js";

import { Restaurant } from "../models.js";
import { User } from "../user.model.js";

import {
  searchRestaurants
} from "../services/restaurant.service.js";

// ========================================
// RESTAURANT SEARCH FILTERS
// ========================================

const filters = {
  cuisine: z.string().trim().min(1).max(80).optional(),

  query: z.string().trim().min(1).max(100).optional(),

  maxPrice: z.number().positive().optional(),

  minRating: z.number().min(0).max(5).optional(),

  minSpice: z.number().int().min(1).max(5).optional(),

  maxSpice: z.number().int().min(1).max(5).optional(),

  maxETA: z.number().positive().optional(),

  vegOnly: z.boolean().optional(),

  excludeAllergens: z.array(
    z.string().trim().min(1).max(60)
  ).max(30).optional()
};

const searchInput = z.object({
  ...filters
}).strict();

const menuInput = z.object({
  restaurantId: z.string().regex(/^R\d{3}$/),
  ...filters
}).strict();

// ========================================
// DISH AND RESTAURANT SCHEMAS
// ========================================

const dishSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  veg_type: z.string(),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  rating: z.number(),
  distance_km: z.number().optional(),
  prep_minutes: z.number().optional(),
  travel_minutes: z.number().optional(),
  eta_minutes: z.number()
});

const restaurantSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  is_open: z.boolean()
});

const searchOutput = z.object({
  total: z.number(),

  restaurants: z.array(
    restaurantSchema.extend({
      price_band: z.union([
        z.number(),
        z.string()
      ]),
      minimum_price: z.number(),
      minimum_eta: z.number(),
      matching_dishes: z.array(dishSchema)
    })
  )
});

const menuOutput = z.object({
  restaurant: restaurantSchema,
  totalDishes: z.number(),
  menu: z.array(dishSchema)
});

// ========================================
// CART SCHEMAS
// ========================================

const cartItemSchema = z.object({
  dishId: z.string(),
  name: z.string(),
  price: z.number(),
  quantity: z.number(),
  subtotal: z.number(),
  vegType: z.string(),
  allergens: z.array(z.string()),
  jainFriendly: z.boolean()
});

const cartOutputSchema = z.object({
  restaurantId: z.string().nullable(),
  restaurantName: z.string().optional(),
  items: z.array(cartItemSchema),
  totalItems: z.number(),
  totalPrice: z.number(),
  budget: z.number(),
  exceedsBudget: z.boolean(),
  requiresExtraConfirmation: z.boolean(),
  etaMinutes: z.number(),
  revision: z.number()
});

const addToCartInput = z.object({
  dishId: z.string()
    .trim()
    .regex(/^D\d{4}$/)
    .describe("Dish ID obtained from the restaurant menu"),

  quantity: z.number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Units to add (default 1), or required final count for set mode"),
  replaceDishId: z.string().regex(/^D\d{4}$/).optional(),
  expectedTotal: z.number().nonnegative().optional(),
  mode: z.enum(["add","set","swap"]).optional(),
  expectedRevision: z.number().int().nonnegative().optional()
}).strict();

// ========================================
// ORDER PREVIEW SCHEMA
// ========================================

const previewOrderOutputSchema = z.object({
  success: z.boolean(),

  confirmationId: z.string()
    .regex(/^[a-f0-9]{64}$/),

  expiresAt: z.string().datetime(),

  restaurantId: z.string(),

  restaurantName: z.string().optional(),

  items: z.array(cartItemSchema),

  totalItems: z.number(),

  totalPrice: z.number(),

  budget: z.number(),

  exceedsBudget: z.boolean(),

  requiresExtraConfirmation: z.boolean(),

  etaMinutes: z.number(),

  deliveryAddress: z.string(),

  warnings: z.array(z.string()),

  message: z.string()
});

// ========================================
// PLACE ORDER SCHEMAS
// ========================================

const placeOrderInputSchema = z.object({
  confirmationId: z.string()
    .regex(/^[a-f0-9]{64}$/)
    .describe("Current valid confirmation ID"),

  confirmed: z.boolean()
    .describe(
      "True only after explicit user confirmation"
    ),

  budgetApproved: z.boolean()
    .optional()
    .describe(
      "True only after explicit budget approval"
    ),

  extraConfirmed: z.boolean()
    .optional()
    .describe(
      "True only after separate second confirmation"
    )
}).strict();

const orderItemSchema = z.object({
  dishId: z.string(),
  name: z.string(),
  price: z.number(),
  quantity: z.number(),
  subtotal: z.number(),
  vegType: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  jainFriendly: z.boolean().optional()
});

const placeOrderOutputSchema = z.object({
  success: z.boolean(),

  message: z.string(),

  orderId: z.string().optional(),

  restaurantName: z.string().optional(),

  items: z.array(orderItemSchema).optional(),

  totalItems: z.number().optional(),

  totalPrice: z.number(),

  status: z.string().optional(),

  etaMinutes: z.number().optional(),

  estimatedDeliveryAt: z.string()
    .datetime()
    .optional(),

  requiresExtraConfirmation: z.boolean(),

  confirmationId: z.string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),

  expiresAt: z.string()
    .datetime()
    .optional()
});

// ========================================
// TRACK ORDER SCHEMAS
// ========================================

const orderIdSchema = z.string()
  .trim()
  .regex(
    /^TWG-[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}$/
  )
  .describe("Order ID returned by place_order");

const orderStatusSchema = z.enum([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED"
]);

const trackOrderInputSchema = z.object({
  orderId: orderIdSchema
}).strict();

const statusHistorySchema = z.object({
  status: orderStatusSchema,
  timestamp: z.string().datetime()
});

const trackOrderOutputSchema = z.object({
  success: z.boolean(),

  orderId: z.string(),

  restaurantName: z.string(),

  items: z.array(orderItemSchema),

  totalPrice: z.number(),

  status: orderStatusSchema,

  statusHistory: z.array(statusHistorySchema),

  deliveryAddress: z.string(),

  etaMinutes: z.number(),

  simulatedRemainingSeconds: z.number()
    .int()
    .nonnegative(),

  createdAt: z.string().datetime(),

  deliveredAt: z.string()
    .datetime()
    .nullish(),

  cancelledAt: z.string()
    .datetime()
    .nullish()
});

// ========================================
// CANCEL ORDER SCHEMAS
// ========================================

const cancelOrderInputSchema = z.object({
  orderId: orderIdSchema,

  reason: z.string()
    .trim()
    .min(1)
    .max(300)
    .optional()
    .describe("Optional cancellation reason")
}).strict();

const cancelOrderOutputSchema = z.object({
  success: z.boolean(),

  message: z.string(),

  orderId: z.string(),

  status: z.literal("CANCELLED"),

  cancellationReason: z.string(),

  cancelledAt: z.string().datetime()
});

// ========================================
// COMMON HELPER FUNCTIONS
// ========================================

function invalidSpiceRange(
  input: z.infer<typeof searchInput>
): boolean {
  return (
    input.minSpice !== undefined &&
    input.maxSpice !== undefined &&
    input.minSpice > input.maxSpice
  );
}

// Standard MCP error response
function toolError(message: string) {
  return {
    content: [
      {
        type: "text" as const,
        text: message
      }
    ],
    isError: true
  };
}

// Standard MCP success response
function toolResult<T extends Record<string, unknown>>(
  data: T
) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data)
      }
    ],
    structuredContent: data
  };
}

// Convert MongoDB dates to JSON-compatible values
function jsonData(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

// ========================================
// CREATE MCP SERVER
// ========================================

export function createMcpServer(userId: string) {

  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0"
  });

  // ========================================
  // TOOL 1 - VIEW CART
  // ========================================

  server.registerTool(
    "view_cart",
    {
      title: "View Cart",

      description:
        "Retrieve the authenticated user's shopping cart, " +
        "including dishes, quantities, prices, budget " +
        "warnings and estimated delivery time.",

      inputSchema: z.object({}).strict(),

      outputSchema: cartOutputSchema
    },

    async () => {
      try {

        const cart = await viewCart(userId);

        const result = cartOutputSchema.parse(cart);

        return toolResult(result);

      } catch (error) {

        return toolError(
          error instanceof CartError
            ? error.message
            : "Unable to retrieve shopping cart"
        );
      }
    }
  );

  // ========================================
  // TOOL 2 - SEARCH RESTAURANTS
  // ========================================

  server.registerTool(
    "search_restaurants",
    {
      title: "Search Restaurants",

      description:
        "Search open restaurants and matching dishes " +
        "in the authenticated user's city. Apply cuisine, " +
        "price in INR, rating, spice, vegetarian, allergen " +
        "and delivery time filters. Always respect the " +
        "user's saved dietary restrictions and budget.",

      inputSchema: searchInput,

      outputSchema: searchOutput
    },

    async (input) => {
      try {

        if (invalidSpiceRange(input)) {
          return toolError(
            "Minimum spice cannot exceed maximum spice"
          );
        }

        const restaurants = await searchRestaurants(
          userId,
          input
        );

        const result = searchOutput.parse({
          total: restaurants.length,
          restaurants
        });

        return toolResult(result);

      } catch {
        return toolError(
          "Unable to search restaurants"
        );
      }
    }
  );

  // ========================================
  // TOOL 3 - GET MENU
  // ========================================

  server.registerTool(
    "get_menu",
    {
      title: "Get Restaurant Menu",

      description:
        "Retrieve a personalized restaurant menu using " +
        "the restaurant ID returned by search_restaurants. " +
        "Return dishes with prices, dietary information, " +
        "allergens, ratings and estimated delivery times.",

      inputSchema: menuInput,

      outputSchema: menuOutput
    },

    async (input) => {
      try {

        const {
          restaurantId,
          ...menuFilters
        } = input;

        if (invalidSpiceRange(menuFilters)) {
          return toolError(
            "Minimum spice cannot exceed maximum spice"
          );
        }

        const user = await User.findById(userId)
          .select("city")
          .lean();

        if (!user) {
          return toolError("User not found");
        }

        const restaurant = await Restaurant.findOne({
          id: restaurantId,
          city: user.city
        })
          .select("-description")
          .lean();

        if (!restaurant) {
          return toolError(
            "Restaurant unavailable in your city"
          );
        }

        if (!restaurant.is_open) {
          return toolError(
            "Restaurant is currently closed"
          );
        }

        const restaurants = await searchRestaurants(
          userId,
          menuFilters
        );

        const selected = restaurants.find(
          item => item.id === restaurantId
        );

        const menu = selected?.matching_dishes ?? [];

        const result = menuOutput.parse({
          restaurant: {
            id: restaurant.id,
            name: restaurant.name,
            cuisine: restaurant.cuisine,
            city: restaurant.city,
            rating: restaurant.rating,
            is_open: restaurant.is_open
          },

          totalDishes: menu.length,

          menu
        });

        return toolResult(result);

      } catch {
        return toolError(
          "Unable to fetch restaurant menu"
        );
      }
    }
  );

  // ========================================
  // TOOL 4 - ADD TO CART
  // ========================================

  server.registerTool(
    "add_to_cart",
    {
      title: "Add to Cart",

      description:
        "Add a selected dish to the authenticated user's " +
        "shopping cart. Validate dietary restrictions, " +
        "allergens, restaurant availability and quantity. " +
        "By default calls increase the quantity. To edit an existing item, use mode set, final quantity and expectedRevision from view_cart. For an approved milder replacement use mode swap with replaceDishId (old), dishId (new), expectedRevision and expectedTotal (new cart total), omitting quantity. Return the " +
        "updated cart, total price, budget warnings and " +
        "estimated delivery time. This does not place " +
        "an order.",

      inputSchema: addToCartInput,

      outputSchema: cartOutputSchema
    },

    async (input) => {
      try {

        const {
          dishId,
          quantity = 1
        } = input;

        if (input.mode === "swap") {
          if (!input.replaceDishId || input.expectedRevision === undefined ||
              input.expectedTotal === undefined || input.quantity !== undefined) {
            return toolError("Swap requires replaceDishId, expectedRevision and expectedTotal. Omit quantity.");
          }
          const swapped = await swapCartItem(userId,input.replaceDishId,dishId,input.expectedRevision,input.expectedTotal);
          return toolResult(cartOutputSchema.parse(swapped));
        }
        if (input.replaceDishId !== undefined || input.expectedTotal !== undefined) {
          return toolError("Replacement fields require swap mode.");
        }
        if (input.mode === "set" && (input.expectedRevision === undefined || input.quantity === undefined)) {
          return toolError("Set mode requires quantity and the current cart revision.");
        }
        if (input.mode !== "set" && input.expectedRevision !== undefined) {
          return toolError("Specify set mode to edit an existing item.");
        }
        const cart = input.mode === "set"
          ? await updateCartItem(userId, dishId, quantity, input.expectedRevision)
          : await addToCart(userId, dishId, quantity);

        const result = cartOutputSchema.parse(cart);

        return toolResult(result);

      } catch (error) {

        return toolError(
          error instanceof CartError
            ? error.message
            : "Cart update unconfirmed. Call view_cart before retrying."
        );
      }
    }
  );

  // ========================================
  // TOOL 5 - PREVIEW ORDER
  // ========================================

  server.registerTool(
    "preview_order",
    {
      title: "Preview Order",

      description:
        "Generate an order preview for the authenticated " +
        "user's current cart. Return restaurant details, " +
        "dishes, quantities, total price in INR, delivery " +
        "address, estimated delivery time, budget warnings " +
        "and confirmation requirements. Generate a " +
        "confirmation ID valid for five minutes. A new " +
        "preview invalidates previous pending confirmations. " +
        "Present the order summary and warnings to the user " +
        "and wait for explicit confirmation.",

      inputSchema: z.object({}).strict(),

      outputSchema: previewOrderOutputSchema
    },

    async () => {
      try {

        const preview = await previewOrder(userId);

        const result = previewOrderOutputSchema.parse({
          ...preview,
          expiresAt: preview.expiresAt.toISOString()
        });

        return toolResult(result);

      } catch (error) {

        return toolError(
          error instanceof CartError
            ? error.message
            : "Unable to generate order preview"
        );
      }
    }
  );

  // ========================================
  // TOOL 6 - PLACE ORDER
  // ========================================

  server.registerTool(
    "place_order",
    {
      title: "Place Order",

      description:
        "Place an order only after the user explicitly " +
        "confirms the order summary generated by " +
        "preview_order. Never assume confirmation. " +
        "If the order exceeds the user's budget, obtain " +
        "explicit budget approval before proceeding. " +
        "Orders above INR 2000 require a separate second " +
        "confirmation. If requiresExtraConfirmation is " +
        "true, present the warning and wait for a new " +
        "user response. Use the newly returned confirmation " +
        "ID. Never automatically confirm or retry an order.",

      inputSchema: placeOrderInputSchema,

      outputSchema: placeOrderOutputSchema
    },

    async (input) => {
      try {

        if (input.confirmed !== true) {
          return toolError(
            "Explicit order confirmation is required"
          );
        }

        const order = await placeOrder(userId, {
          confirmationId: input.confirmationId,
          confirmed: input.confirmed,
          budgetApproved:
            input.budgetApproved ?? false,
          extraConfirmed:
            input.extraConfirmed ?? false
        });

        const result = placeOrderOutputSchema.parse(
          jsonData(order)
        );

        // Handle additional confirmation
        if (result.requiresExtraConfirmation) {

          if (
            result.success ||
            !result.confirmationId ||
            !result.expiresAt ||
            result.orderId
          ) {
            return toolError(
              "Unexpected confirmation response. " +
              "Check order history before retrying."
            );
          }

          return toolResult(result);
        }

        // Validate successful order placement
        if (
          !result.success ||
          !result.orderId ||
          !result.estimatedDeliveryAt
        ) {
          return toolError(
            "Order outcome is uncertain. " +
            "Check order history before retrying."
          );
        }

        return toolResult(result);

      } catch (error) {

        return toolError(
          error instanceof CartError
            ? error.message
            : "Order outcome is uncertain. Check order history before retrying."
        );
      }
    }
  );

  // ========================================
  // TOOL 7 - TRACK ORDER
  // ========================================

  server.registerTool(
    "track_order",
    {
      title: "Track Order",

      description:
        "Track an existing order belonging to the " +
        "authenticated user. Return the current delivery " +
        "status, restaurant name, ordered dishes, total " +
        "price, delivery address, estimated delivery time, " +
        "remaining simulated delivery seconds and complete " +
        "order status history. Use the exact order ID " +
        "returned by place_order.",

      inputSchema: trackOrderInputSchema,

      outputSchema: trackOrderOutputSchema
    },

    async (input) => {
      try {

        const tracking = await trackOrder(
          userId,
          input.orderId
        );

        // Convert dates and validate tracking response
        const result = trackOrderOutputSchema.parse(
          jsonData(tracking)
        );

        return toolResult(result);

      } catch (error) {

        return toolError(
          error instanceof CartError
            ? error.message
            : "Unable to track this order"
        );
      }
    }
  );

  // ========================================
  // TOOL 8 - CANCEL ORDER
  // ========================================

  server.registerTool(
    "cancel_order",
    {
      title: "Cancel Order",

      description:
        "Cancel an eligible order belonging to the " +
        "authenticated user only when the user explicitly " +
        "requests cancellation of that specific order. " +
        "Ask for clarification if the order is unclear. " +
        "Cancellation is allowed only during PLACED or " +
        "ACCEPTED status within the first 30 seconds. " +
        "Use the cancellation reason provided by the user " +
        "if available. Never cancel automatically.",

      inputSchema: cancelOrderInputSchema,

      outputSchema: cancelOrderOutputSchema
    },

    async (input) => {
      try {

        const cancellation = await cancelOrder(
          userId,
          input.orderId,
          input.reason
        );

        // Convert dates and validate cancellation response
        const result = cancelOrderOutputSchema.parse(
          jsonData(cancellation)
        );

        return toolResult(result);

      } catch (error) {

        return toolError(
          error instanceof CartError
            ? error.message
            : "Cancellation unconfirmed. Use track_order to check the status."
        );
      }
    }
  );

  return server;
}