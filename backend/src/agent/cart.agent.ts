import { z } from "zod";

import {
  createAgentMCPClient,
  MCPClientError
} from "./mcp.client.js";

import {
  getDishByPosition,
  getSelectedDish,
  saveSelectedDish
} from "./memory.service.js";

// ========================================
// CART RESPONSE VALIDATION
// ========================================

const cartSchema = z.object({
  restaurantId: z.string().nullable(),

  restaurantName: z.string().optional(),

  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      price: z.number(),
      quantity: z.number(),
      subtotal: z.number(),
      vegType: z.string(),
      allergens: z.array(z.string()),
      jainFriendly: z.boolean()
    })
  ),

  totalItems: z.number(),

  totalPrice: z.number(),

  budget: z.number(),

  exceedsBudget: z.boolean(),

  requiresExtraConfirmation: z.boolean(),

  etaMinutes: z.number(),

  revision: z.number()
});

// ========================================
// POSITION MAPPING
// ========================================

const positions: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10
};

// ========================================
// EXTRACT DISH POSITION
// ========================================

function extractPosition(
  value: string
): number | null {

  const text = value.toLowerCase().trim();

  for (const [word, number] of Object.entries(
    positions
  )) {

    const pattern = new RegExp(
      `\\b${word}\\b`
    );

    if (pattern.test(text)) {
      return number;
    }
  }

  const numericMatch = text.match(
    /\b(\d+)(?:st|nd|rd|th)?\b/
  );

  if (numericMatch?.[1]) {
    return Number(numericMatch[1]);
  }

  return null;
}

// ========================================
// FORMAT CART RESPONSE
// ========================================

function formatCartResponse(
  cart: z.infer<typeof cartSchema>,
  dishId: string,
  addedQuantity: number
): string {

  const item = cart.items.find(
    current => current.dishId === dishId
  );

  if (!item) {
    return (
      "The cart was updated. " +
      "Please check your cart before continuing."
    );
  }

  let message =
    `I've added ${addedQuantity} × ${item.name} ` +
    "to your cart!\n\n";

  message +=
    `Restaurant: ${cart.restaurantName ?? "Unknown"}\n`;

  message += `Price per item: ₹${item.price}\n`;

  message += `Dish quantity: ${item.quantity}\n`;

  message += `Total items: ${cart.totalItems}\n`;

  message += `Total amount: ₹${cart.totalPrice}\n`;

  message += `Your budget: ₹${cart.budget}\n`;

  message +=
    `Estimated delivery: ${cart.etaMinutes} minutes\n`;

  if (cart.exceedsBudget) {

    const excess = cart.totalPrice - cart.budget;

    message +=
      `\n⚠️ Your cart exceeds your budget by ₹${excess}.\n`;
  }

  if (cart.requiresExtraConfirmation) {

    message +=
      "\nAdditional confirmation will be required " +
      "because your order exceeds ₹2000.\n";
  }

  message +=
    "\nWould you like to view your cart or explore more dishes?";

  return message;
}

// ========================================
// HANDLE CONVERSATIONAL CART REQUESTS
// ========================================

export async function handleCartRequest(
  message: string,
  token: string
) {

  const text = message
    .toLowerCase()
    .trim()
    .replace(/[.!]+$/, "")
    .trim();

  // Recognize explicit add requests only
  const addPattern =
    /^(?:please\s+)?add\s+(.+?)(?:\s+to\s+(?:my\s+|the\s+)?cart)?$/i;

  const match = text.match(addPattern);

  if (!match?.[1]) {
    return null;
  }

  let selection = match[1].trim();

  let quantity = 1;

  // Accept requests such as:
  // Add 2 of the second one

  const quantityMatch = selection.match(
    /^(\d+)\s+of\s+(.+)$/i
  );

  if (quantityMatch?.[1] && quantityMatch[2]) {

    quantity = Number(quantityMatch[1]);

    selection = quantityMatch[2].trim();
  }

  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 100
  ) {

    return {
      success: false,

      message:
        "Please select a quantity between 1 and 100.",

      toolUsed: null
    };
  }

  // Match one specific numbered selection
  const numberedSelection =
    /^(?:the\s+)?(?:(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th)?)(?:\s+(?:one|dish|item|option))?|(?:item|option|dish|number)\s*#?\s*\d+)$/i;

  // Match a previously selected dish
  const selectedReference =
    /^(?:it|that|this|that one|this one|that dish|this dish|the selected dish)$/i;

  const isNumbered = numberedSelection.test(selection);

  const isSelected = selectedReference.test(selection);

  // Prevent ambiguous requests from changing cart
  if (!isNumbered && !isSelected) {

    return {
      success: false,

      message:
        "Please specify which dish to add. " +
        "For example, say 'Add the second one to my cart.'",

      toolUsed: null
    };
  }

  const client = await createAgentMCPClient(token);

  try {

    const position = isNumbered
      ? extractPosition(selection)
      : null;

    const dish = position !== null
      ? getDishByPosition(token, position)
      : getSelectedDish(token);

    if (!dish) {

      return {
        success: false,

        message:
          "I couldn't identify that dish. " +
          "Please search for food or select a valid " +
          "dish number from the recommendations.",

        toolUsed: "conversation_memory"
      };
    }

    // Recheck current menu before changing cart
    const menu = await client.executeTool(
      "get_menu",
      {
        restaurantId: dish.restaurantId
      }
    );

    const menuSchema = z.object({
      menu: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          price: z.number()
        })
      )
    });

    const verifiedMenu = menuSchema.parse(menu);

    const currentDish = verifiedMenu.menu.find(
      item => item.id === dish.dishId
    );

    if (!currentDish) {

      return {
        success: false,

        message:
          "That dish is no longer available for your " +
          "current preferences. Please search again.",

        toolUsed: "get_menu"
      };
    }

    // Prevent adding a dish at an unexpected price
    if (
      currentDish.price !== dish.price ||
      currentDish.name !== dish.dishName
    ) {

      return {
        success: false,

        message:
          "The dish details or price have changed. " +
          "Please refresh your recommendations before adding it.",

        toolUsed: "get_menu"
      };
    }

    // Add dish using authenticated MCP tool
    const result = await client.executeTool(
      "add_to_cart",
      {
        dishId: dish.dishId,
        quantity
      }
    );

    const cart = cartSchema.parse(result);

    // Remember selected dish
    saveSelectedDish(token, dish.dishId);

    return {
      success: true,

      message: formatCartResponse(
        cart,
        dish.dishId,
        quantity
      ),

      toolUsed: "add_to_cart",

      data: cart
    };

  } catch (error) {

    return {
      success: false,

      message:
        error instanceof MCPClientError
          ? error.message
          : "Cart update unconfirmed. Please view your cart before retrying.",

      toolUsed: "add_to_cart"
    };

  } finally {

    await client.close();
  }
}