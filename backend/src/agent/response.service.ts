import { takeSwap, rememberSwap, swapCommand, selectLine, milder } from "./swap.js";
import { parseQuantity, chooseItem } from "./quantity.js";
import { parseSearch, emptySearch } from "./search-plan.js";
import {
  handleTrackingRequest
} from "./tracking.agent.js";

import {
  handleOrderRequest,
  clearPendingCheckout
} from "./order.agent.js";

import { z } from "zod";

import {
  handleCartRequest
} from "./cart.agent.js";

import {
  processAIRequest
} from "./gemini.service.js";

import {
  createAgentMCPClient
} from "./mcp.client.js";

import {
  saveRecommendations,
  getRecommendations,
  getDishByPosition,
  saveSelectedDish,
  getSelectedDish,
  saveLastRestaurant,
  getLastRestaurant,
  clearRecommendations,
  type RecommendedDish
} from "./memory.service.js";

// ========================================
// DISH VALIDATION SCHEMA
// ========================================

const dishSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  rating: z.number(),
  veg_type: z.string(),
  eta_minutes: z.number(),
  allergens: z.array(z.string())
});

// ========================================
// RESTAURANT VALIDATION SCHEMA
// ========================================

const restaurantSchema = z.object({
  id: z.string(),
  name: z.string(),
  cuisine: z.string(),
  city: z.string(),
  rating: z.number(),
  matching_dishes: z.array(dishSchema)
});

// ========================================
// SEARCH VALIDATION SCHEMA
// ========================================

const filteredSearchSchema = z.object({
  total: z.number(),
  restaurants: z.array(restaurantSchema.extend({
    is_open: z.boolean(),
    price_band: z.union([z.number(),z.string()]),
    matching_dishes: z.array(dishSchema.extend({
      jain_friendly: z.boolean(),
      spice_level: z.number()
    }))
  }))
});

const searchSchema = z.object({
  total: z.number(),
  restaurants: z.array(restaurantSchema)
});

// ========================================
// MENU VALIDATION SCHEMA
// ========================================

const menuSchema = z.object({
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    cuisine: z.string(),
    rating: z.number()
  }),

  totalDishes: z.number(),

  menu: z.array(dishSchema)
});

// ========================================
// CART VALIDATION SCHEMA
// ========================================

const cartSchema = z.object({
  restaurantName: z.string().optional(),

  totalItems: z.number(),

  totalPrice: z.number(),

  budget: z.number(),

  exceedsBudget: z.boolean(),

  requiresExtraConfirmation: z.boolean(),

  etaMinutes: z.number(),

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
// EXTRACT DISH POSITION
// ========================================

function extractPosition(
  message: string
): number | null {

  const text = message.toLowerCase().trim();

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
    /\b(\d+)(?:st|nd|rd|th)\b/
  );

  if (numericMatch?.[1]) {
    return Number(numericMatch[1]);
  }

  const itemMatch = text.match(
    /\b(?:item|option|dish|number)\s*#?\s*(\d+)\b/
  );

  if (itemMatch?.[1]) {
    return Number(itemMatch[1]);
  }

  return null;
}

// ========================================
// FORMAT DISH DETAILS
// ========================================

function formatDishDetails(
  dish: RecommendedDish
): string {

  let message =
    `Here are the details of ${dish.dishName}.\n\n`;

  message +=
    `Restaurant: ${dish.restaurantName}\n`;

  message += `Price: ₹${dish.price}\n`;

  message += `Rating: ${dish.rating}/5\n`;

  message += `Delivery: ${dish.eta} minutes\n`;

  message += `Food type: ${dish.type}\n`;

  message +=
    `Listed allergens: ${
      dish.allergens.length > 0
        ? dish.allergens.join(", ")
        : "None listed"
    }\n`;

  return message;
}

// ========================================
// FORMAT RECOMMENDATIONS
// ========================================

function formatRecommendations(
  recommendations: RecommendedDish[]
): string {

  let message = "";

  recommendations.forEach((dish, index) => {

    message +=
      `${index + 1}. ${dish.dishName}\n`;

    message +=
      `Restaurant: ${dish.restaurantName}\n`;

    message += `Price: ₹${dish.price}\n`;

    message += `Rating: ${dish.rating}/5\n`;

    message +=
      `Delivery: ${dish.eta} minutes\n`;

    message += `Food type: ${dish.type}\n`;

    message +=
      `Listed allergens: ${
        dish.allergens.length > 0
          ? dish.allergens.join(", ")
          : "None listed"
      }\n\n`;
  });

  return message;
}

// ========================================
// RESTAURANT SEARCH RESPONSE
// ========================================

function formatRestaurantSearch(
  data: unknown,
  token: string
): string {

  const search = searchSchema.parse(data);

  if (search.restaurants.length === 0) {

    clearRecommendations(token);

    return (
      "I couldn't find any matching restaurants. " +
      "Would you like to try another cuisine " +
      "or adjust your budget?"
    );
  }

  const recommendations: RecommendedDish[] =
    search.restaurants
      .flatMap(restaurant =>
        restaurant.matching_dishes.map(dish => ({
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          dishId: dish.id,
          dishName: dish.name,
          price: dish.price,
          rating: dish.rating,
          eta: dish.eta_minutes,
          type: dish.veg_type,
          allergens: dish.allergens
        }))
      )
      .sort((a, b) =>
        b.rating - a.rating ||
        a.price - b.price ||
        a.eta - b.eta
      )
      .slice(0, 5);

  if (recommendations.length === 0) {

    clearRecommendations(token);

    return "I couldn't find any matching dishes.";
  }

  // Remember dishes in displayed order
  saveRecommendations(token, recommendations);

  let message =
    `I found ${search.total} matching restaurants!\n\n`;

  message += "Here are my top recommendations:\n\n";

  message += formatRecommendations(
    recommendations
  );

  message +=
    "Would you like to add any of these dishes " +
    "to your cart?";

  return message;
}

// ========================================
// RESTAURANT MENU RESPONSE
// ========================================

function formatMenu(
  data: unknown,
  token: string
): string {

  const result = menuSchema.parse(data);

  saveLastRestaurant(
    token,
    result.restaurant.id
  );

  if (result.menu.length === 0) {

    clearRecommendations(token);

    return (
      "This restaurant currently has no dishes " +
      "matching your preferences."
    );
  }

  const recommendations: RecommendedDish[] =
    result.menu.slice(0, 10).map(dish => ({
      restaurantId: result.restaurant.id,
      restaurantName: result.restaurant.name,
      dishId: dish.id,
      dishName: dish.name,
      price: dish.price,
      rating: dish.rating,
      eta: dish.eta_minutes,
      type: dish.veg_type,
      allergens: dish.allergens
    }));

  // Remember the displayed menu
  saveRecommendations(token, recommendations);

  let message =
    `Here is the menu from ${result.restaurant.name}.\n\n`;

  message +=
    `Cuisine: ${result.restaurant.cuisine}\n`;

  message +=
    `Rating: ${result.restaurant.rating}/5\n`;

  message +=
    `Available dishes: ${result.totalDishes}\n\n`;

  message += formatRecommendations(
    recommendations
  );

  message +=
    "Which dish would you like to add to your cart?";

  return message;
}

// ========================================
// CART RESPONSE
// ========================================

function formatCart(
  data: unknown
): string {

  const cart = cartSchema.parse(data);

  if (cart.totalItems === 0) {

    return (
      "Your cart is currently empty. " +
      "What would you like to eat today?"
    );
  }

  let message = "Here's your current cart:\n\n";

  if (cart.restaurantName) {

    message +=
      `Restaurant: ${cart.restaurantName}\n\n`;
  }

  cart.items.forEach((item, index) => {

    message +=
      `${index + 1}. ${item.name}\n`;

    message +=
      `Quantity: ${item.quantity}\n`;

    message +=
      `Subtotal: ₹${item.subtotal}\n\n`;
  });

  message +=
    `Total items: ${cart.totalItems}\n`;

  message +=
    `Total amount: ₹${cart.totalPrice}\n`;

  message +=
    `Your budget: ₹${cart.budget}\n`;

  message +=
    `Estimated delivery: ${cart.etaMinutes} minutes\n`;

  if (cart.exceedsBudget) {

    const excess = cart.totalPrice - cart.budget;

    message +=
      `\nYour cart exceeds your budget by ₹${excess}.\n`;
  }

  if (cart.requiresExtraConfirmation) {

    message +=
      "\nThis order requires additional confirmation " +
      "because it exceeds ₹2000.\n";
  }

  return message;
}

// ========================================
// HANDLE MEMORY-BASED FOLLOW-UP REQUESTS
// ========================================

async function handleMemoryRequest(
  message: string,
  token: string
) {

  const text = message.toLowerCase().trim();

  const position = extractPosition(text);

  const previousRequest =
    /\b(previous recommendations|previous options|show them again|show previous dishes|repeat recommendations)\b/.test(
      text
    );

  const previousMenuRequest =
    /\b(that restaurant|same restaurant|previous restaurant)\b/.test(
      text
    ) && /\bmenu\b/.test(text);

  const selectedDishRequest =
    /\b(that dish|this dish|that one|its price|its rating)\b/.test(
      text
    );

  const detailsRequest =
    /\b(price|cost|rating|details|tell me|how much|how long|delivery|minutes|allergens|ingredients|which restaurant)\b/.test(
      text
    );

  // Prevent actions from being treated as questions
  const actionRequest =
    /\b(add|order|buy|cancel|remove|place|confirm|checkout)\b/.test(
      text
    );

  if (actionRequest) {
    return null;
  }

  if (
    !previousRequest &&
    !previousMenuRequest &&
    !(detailsRequest &&
      (position !== null || selectedDishRequest))
  ) {
    return null;
  }

  // Authenticate before accessing conversation memory
  const client = await createAgentMCPClient(token);

  try {

    // ----------------------------------------
    // Retrieve previous recommendations
    // ----------------------------------------

    if (previousRequest) {

      const recommendations =
        getRecommendations(token);

      if (recommendations.length === 0) {

        return {
          success: true,

          message:
            "I don't have any previous recommendations yet. " +
            "What would you like to eat?",

          toolUsed: "conversation_memory"
        };
      }

      return {
        success: true,

        message:
          "Here are your previous recommendations:\n\n" +
          formatRecommendations(recommendations),

        toolUsed: "conversation_memory",

        data: recommendations
      };
    }

    // ----------------------------------------
    // Retrieve previous restaurant menu
    // ----------------------------------------

    if (previousMenuRequest) {

      const restaurantId = getLastRestaurant(token);

      if (!restaurantId) {

        return {
          success: true,

          message:
            "Which restaurant would you like to see?",

          toolUsed: "conversation_memory"
        };
      }

      const menu = await client.executeTool(
        "get_menu",
        { restaurantId }
      );

      return {
        success: true,

        message: formatMenu(menu, token),

        toolUsed: "get_menu",

        data: menu
      };
    }

    // ----------------------------------------
    // Find dish using conversation memory
    // ----------------------------------------

    const dish = position !== null
      ? getDishByPosition(token, position)
      : getSelectedDish(token);

    if (!dish) {

      return {
        success: true,

        message:
          "I couldn't identify that dish. " +
          "Please select a number from the displayed recommendations.",

        toolUsed: "conversation_memory"
      };
    }

    // ----------------------------------------
    // Verify current menu and availability
    // ----------------------------------------

    const currentMenu = await client.executeTool(
      "get_menu",
      {
        restaurantId: dish.restaurantId
      }
    );

    const verifiedMenu = menuSchema.parse(
      currentMenu
    );

    const currentDish = verifiedMenu.menu.find(
      item => item.id === dish.dishId
    );

    if (!currentDish) {

      return {
        success: true,

        message:
          "That dish is no longer available for your " +
          "current preferences. Please search again.",

        toolUsed: "get_menu"
      };
    }

    const verifiedDish: RecommendedDish = {
      restaurantId: verifiedMenu.restaurant.id,
      restaurantName: verifiedMenu.restaurant.name,
      dishId: currentDish.id,
      dishName: currentDish.name,
      price: currentDish.price,
      rating: currentDish.rating,
      eta: currentDish.eta_minutes,
      type: currentDish.veg_type,
      allergens: currentDish.allergens
    };

    // Remember the selected dish
    saveSelectedDish(token, verifiedDish.dishId);

    let responseMessage = "";

    // ----------------------------------------
    // Allergen and ingredient questions
    // ----------------------------------------

    if (/\b(ingredients|allergens)\b/.test(text)) {

      responseMessage =
        `${verifiedDish.dishName} has the following listed allergens: ` +
        (
          verifiedDish.allergens.length > 0
            ? verifiedDish.allergens.join(", ")
            : "None listed"
        ) +
        ". Complete ingredient and cross-contact information is unavailable.";

    }

    // ----------------------------------------
    // Price questions
    // ----------------------------------------

    else if (/\b(price|cost|how much)\b/.test(text)) {

      responseMessage =
        `${verifiedDish.dishName} from ` +
        `${verifiedDish.restaurantName} costs ₹${verifiedDish.price}.`;

    }

    // ----------------------------------------
    // Delivery time questions
    // ----------------------------------------

    else if (/\b(how long|delivery|minutes)\b/.test(text)) {

      responseMessage =
        `${verifiedDish.dishName} has an estimated ` +
        `delivery time of ${verifiedDish.eta} minutes.`;

    }

    // ----------------------------------------
    // Rating questions
    // ----------------------------------------

    else if (/\brating\b/.test(text)) {

      responseMessage =
        `${verifiedDish.dishName} has a rating of ` +
        `${verifiedDish.rating}/5.`;

    }

    // ----------------------------------------
    // General dish details
    // ----------------------------------------

    else {

      responseMessage = formatDishDetails(
        verifiedDish
      );
    }

    return {
      success: true,

      message: responseMessage,

      toolUsed: "conversation_memory",

      data: verifiedDish
    };

  } finally {

    await client.close();
  }
}

// ========================================
// MAIN CONVERSATIONAL AI FUNCTION
// ========================================

export async function generateAgentResponse(
  message: string,
  token: string
) {

  try {

    // ----------------------------------------
    // Validate user message
    // ----------------------------------------

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 2000
    ) {

      return {
        success: false,

        message: "Please enter a valid message.",

        toolUsed: null
      };
    }

    // ----------------------------------------
    // Validate authentication token
    // ----------------------------------------

    if (!token || !token.trim()) {

      return {
        success: false,

        message: "Authentication is required.",

        toolUsed: null
      };
    }

    // ========================================
    // HANDLE AI CART MANAGEMENT
    // ========================================

    const prior = takeSwap(token);
    const swap = swapCommand(message);
    if (swap) {
      clearPendingCheckout(token);
      const reply = (message:string) => ({success:true,toolUsed:null,message});
      if (swap.action === "cancel swap") return reply("Swap cancelled. Your cart is unchanged.");
      if (swap.action === "clarify") return reply('Which dish should be milder? Try "Swap item 1 for something less spicy".');
      if (swap.action === "confirm swap" && !prior) return reply("No active swap. Please request a new suggestion.");
      const client = await createAgentMCPClient(token);
      try {
        const cart = cartSchema.extend({restaurantId:z.string().nullable(),revision:z.number().int()})
          .parse(await client.executeTool("view_cart",{}));
        const show = (message:string) => ({success:true,toolUsed:"view_cart" as const,data:cart,message});
        if (!cart.items.length || !cart.restaurantId) return show("Your cart is empty. Which dish would you like to add?");
        const confirming = swap.action === "confirm swap";
        const line = confirming ? cart.items.find(i => i.dishId === prior?.oldId)
          : selectLine(swap.target ?? "",cart.items);
        if (confirming && (!line || cart.revision !== prior?.revision)) return show("The cart changed. Please request a new swap.");
        if (!line) return show('Which item should I swap? Try "Swap item 1 for something less spicy".\n\n'+formatCart(cart));
        const {menu} = menuSchema.extend({menu:z.array(dishSchema.extend({spice_level:z.number()}))})
          .parse(await client.executeTool("get_menu",{restaurantId:cart.restaurantId}));
        const offer = milder(cart,line,menu);
        if (!offer) return show("I couldn't find a milder option here within budget and dietary limits. Your cart is unchanged.");
        if (!confirming) {
          rememberSwap(token,offer);
          return show(offer.details+'\n\nYour cart is unchanged. Reply "Confirm swap" or "Cancel swap" within two minutes.');
        }
        if (JSON.stringify(offer) !== JSON.stringify(prior)) return show("The suggestion changed. Please request a new swap.");
        const updated = await client.executeTool("add_to_cart",{
          mode:"swap",replaceDishId:offer.oldId,dishId:offer.dishId,
          expectedRevision:offer.revision,expectedTotal:offer.total
        });
        return {success:true,toolUsed:"add_to_cart",data:updated,message:"Swap complete.\n\n"+formatCart(updated)};
      } catch {
        return {success:false,toolUsed:null,message:"I couldn't verify the swap. Check your cart before retrying."};
      } finally {
        await client.close();
      }
    }

    const directCartRequest = message
      .toLowerCase()
      .trim()
      .replace(/[.!?]+$/, "")
      .trim();

    const cartCommands = [
      "show my cart",
      "view my cart",
      "show cart",
      "view cart",
      "my cart",
      "what is in my cart",
      "what's in my cart",
      "what is in my shopping cart",
      "show my shopping cart",
      "how much is my total",
      "cart total"
    ];

    if (cartCommands.includes(directCartRequest)) {

      const client = await createAgentMCPClient(token);

      try {

        const cart = await client.executeTool(
          "view_cart",
          {}
        );

        return {
          success: true,
          message: formatCart(cart),
          toolUsed: "view_cart",
          data: cart
        };

      } finally {

        await client.close();
      }
    }

    const trackingResponse = await handleTrackingRequest(
      message,
      token
    );

    if (trackingResponse) {
      return trackingResponse;
    }

    // Handle conversational order placement
    const orderResponse = await handleOrderRequest(
      message,
      token
    );

    if (orderResponse) {
      return orderResponse;
    }

    // Handle conversational cart requests
    const cartResponse = await handleCartRequest(
      message,
      token
    );

    if (cartResponse) {

      if (
        cartResponse.success &&
        cartResponse.toolUsed === "add_to_cart"
      ) {
        clearPendingCheckout(token);
      }

      return cartResponse;
    }

    // ========================================
    // HANDLE CONVERSATION MEMORY
    // ========================================

    const memoryResponse =
      await handleMemoryRequest(
        message,
        token
      );

    if (memoryResponse) {
      return memoryResponse;
    }

    // ========================================
    // CLARIFY QUANTITIES AND HANDLE STRUCTURED SEARCH BEFORE GEMINI
    // ========================================

    // Use a fresh authenticated cart. Never infer a cart line from recommendation positions.
    const edit = parseQuantity(message);
    if (edit) {
      const client = await createAgentMCPClient(token);
      try {
        const snapshot = cartSchema.extend({revision:z.number().int().nonnegative()})
          .parse(await client.executeTool("view_cart", {}));
        const selection = chooseItem(edit, snapshot.items);
        if (!selection.item) {
          return {success:true, message:selection.feedback + "\n\n" + formatCart(snapshot),
            toolUsed:"view_cart",data:snapshot};
        }
        clearPendingCheckout(token);
        const updated = await client.executeTool("add_to_cart",{
          dishId:selection.item.dishId,
          quantity:edit.quantity,
          mode:"set",
          expectedRevision:snapshot.revision
        });
        return {success:true,toolUsed:"add_to_cart",data:updated,
          message:"Updated "+selection.item.name+" to "+edit.quantity+".\n\n"+formatCart(updated)};
      } catch {
        return {success:false,toolUsed:null,
          message:"I couldn't verify the quantity change. Check your cart before retrying."};
      } finally {
        await client.close();
      }
    }

    const plan = parseSearch(message);
    if (plan) {
      const client = await createAgentMCPClient(token);
      try {
        const raw = await client.executeTool("search_restaurants", plan.args);
        const source = filteredSearchSchema.parse(raw);
        const lightOption = /\b(salad|idli|sprouts|upma|khichdi)\b/i;
        const eligible = (d: {jain_friendly?:boolean; veg_type:string}) =>
          !plan.jain || (d.jain_friendly === true && d.veg_type === "veg");
        const preferLight = plan.light && source.restaurants.some(shop =>
          shop.matching_dishes.some(d => eligible(d) && lightOption.test(d.name)));
        // Prefer daypart matches only inside the existing, filtered candidate set.
        const meal = /\bbreakfast\b/i.test(message) ? /idli|dosa|paratha|upma|vada\b/i
          : /\blunch\b/i.test(message) ? /thali|rice|biryani|khichdi|roll|bowl|salad/i
          : /\bdinner\b/i.test(message) ? /thali|dal|biryani|curry|paneer|noodles|masala/i
          : null;
        const mealAvailable = meal && source.restaurants.some(shop =>
          shop.matching_dishes.some(d => eligible(d) && (!preferLight || lightOption.test(d.name)) && meal.test(d.name)));
        const restaurants = source.restaurants.map(shop => {
          const dishes = shop.matching_dishes.filter(d =>
            eligible(d) && (!preferLight || lightOption.test(d.name)) && (!mealAvailable || !meal || meal.test(d.name)));
          return {...shop, matching_dishes:dishes,
            minimum_price:Math.min(...dishes.map(d => d.price)),
            minimum_eta:Math.min(...dishes.map(d => d.eta_minutes))};
        }).filter(shop => shop.matching_dishes.length > 0);
        const data = {total:restaurants.length, restaurants};
        if (!restaurants.length) {
          clearRecommendations(token);
          return {success:true, message:emptySearch(plan), data, toolUsed:"search_restaurants"};
        }
        let note = plan.light ? "I don't have nutrition data to verify which meals are light. " : "";
        if (plan.excluded.length || plan.ingredient) {
          note += "Allergen labels are from the menu. Please check cross-contact with the restaurant. ";
        }
        return {success:true, message:note + formatRestaurantSearch(data, token),
          toolUsed:"search_restaurants", data};
      } finally {
        await client.close();
      }
    }

    const result = await processAIRequest(
      message,
      token
    );

    // Handle direct Gemini responses
    if (
      result.type === "message" ||
      result.type === "clarification"
    ) {

      return {
        success: result.success,

        message:
          result.message ||
          "Could you provide more details?",

        toolUsed: null
      };
    }

    let responseMessage: string;

    // ========================================
    // FORMAT MCP TOOL RESPONSES
    // ========================================

    switch (result.tool) {

      case "search_restaurants":

        responseMessage = formatRestaurantSearch(
          result.data,
          token
        );

        break;

      case "get_menu":

        responseMessage = formatMenu(
          result.data,
          token
        );

        break;

      case "view_cart":

        responseMessage = formatCart(
          result.data
        );

        break;

      default:

        responseMessage =
          "I couldn't process that request. " +
          "Could you rephrase it?";
    }

    return {
      success: true,

      message: responseMessage,

      toolUsed: result.tool,

      data: result.data
    };

  } catch (error) {

    console.error(
      "Agent response failed:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return {
      success: false,

      message:
        "I couldn't process your request right now. " +
        "Please try again.",

      toolUsed: null
    };
  }
}