import { Cart } from "../cart.model.js";
import { Dish, Restaurant } from "../models.js";
import { User } from "../user.model.js";

import {
  isDietAllowed,
  isAllergenSafe
} from "./restaurant.service.js";

import {
  calculateETA,
  getUserCoordinates
} from "./eta.service.js";

// Custom cart errors
export class CartError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "CartError";
  }
}

// Validate quantity
function validateQuantity(quantity: number) {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 100
  ) {
    throw new CartError(
      400,
      "Quantity must be between 1 and 100"
    );
  }
}

// Find or initialize a user's cart
async function getCart(userId: string) {
  const cart = await Cart.findOneAndUpdate(
    { userId },
    {
      $setOnInsert: {
        userId,
        items: [],
        restaurantId: null,
        revision: 0
      }
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true
    }
  );

  if (!cart) {
    throw new CartError(500, "Unable to load cart");
  }

  return cart;
}

// Validate and calculate cart details
async function calculateCart(
  userId: string,
  items: Array<{ dishId: string; quantity: number }>,
  restaurantId: string | null
) {
  const user = await User.findById(userId).lean();

  if (!user) {
    throw new CartError(404, "User not found");
  }

  if (items.length === 0) {
    return {
      restaurantId: null,
      items: [],
      totalItems: 0,
      totalPrice: 0,
      budget: user.budget,
      exceedsBudget: false,
      requiresExtraConfirmation: false,
      etaMinutes: 0
    };
  }

  const restaurant = await Restaurant.findOne({
    id: restaurantId,
    city: user.city
  }).lean();

  if (!restaurant) {
    throw new CartError(
      404,
      "Restaurant unavailable in your city"
    );
  }

  if (!restaurant.is_open) {
    throw new CartError(
      409,
      "Restaurant is currently closed"
    );
  }

  const dishes = await Dish.find({
    id: { $in: items.map(item => item.dishId) },
    restaurant_id: restaurantId
  }).lean();

  const location = getUserCoordinates(
    user.city,
    user.lat,
    user.lng
  );

  let totalPrice = 0;
  let totalItems = 0;
  let etaMinutes = 0;

  const cartItems = [];

  for (const item of items) {
    validateQuantity(item.quantity);

    const dish = dishes.find(
      d => d.id === item.dishId
    );

    if (!dish) {
      throw new CartError(
        404,
        "Dish unavailable"
      );
    }

    // Dietary restriction guardrail
    if (
      !isDietAllowed(
        user.diet,
        dish.veg_type,
        dish.jain_friendly
      )
    ) {
      throw new CartError(
        403,
        "Dish violates dietary preferences"
      );
    }

    // Allergen guardrail
    if (
      !isAllergenSafe(
        dish.allergens,
        user.allergens
      )
    ) {
      throw new CartError(
        403,
        "Dish conflicts with allergen restrictions"
      );
    }

    const subtotal = dish.price * item.quantity;

    totalPrice += subtotal;
    totalItems += item.quantity;

    const eta = calculateETA(
      restaurant.lat,
      restaurant.lng,
      location.lat,
      location.lng,
      dish.prep_minutes
    );

    etaMinutes = Math.max(
      etaMinutes,
      eta.eta_minutes
    );

    cartItems.push({
      dishId: dish.id,
      name: dish.name,
      price: dish.price,
      quantity: item.quantity,
      subtotal,
      vegType: dish.veg_type,
      allergens: dish.allergens,
      jainFriendly: dish.jain_friendly
    });
  }

  return {
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    items: cartItems,
    totalItems,
    totalPrice,
    budget: user.budget,
    exceedsBudget: totalPrice > user.budget,
    requiresExtraConfirmation: totalPrice > 2000,
    etaMinutes
  };
}

// Add a dish to the cart
export async function addToCart(
  userId: string,
  dishId: string,
  quantity: number = 1
) {
  validateQuantity(quantity);

  const dish = await Dish.findOne({
    id: dishId
  }).lean();

  if (!dish) {
    throw new CartError(404, "Dish not found");
  }

  const cart = await getCart(userId);

  if (
    cart.restaurantId &&
    cart.restaurantId !== dish.restaurant_id
  ) {
    throw new CartError(
      409,
      "Clear your cart before changing restaurants"
    );
  }

  const existingItem = cart.items.find(
    item => item.dishId === dishId
  );

  if (existingItem) {
    const newQuantity =
      existingItem.quantity + quantity;

    validateQuantity(newQuantity);

    existingItem.quantity = newQuantity;
  } else {
    cart.items.push({
      dishId,
      quantity
    });
  }

  cart.restaurantId = dish.restaurant_id;

  const summary = await calculateCart(
    userId,
    cart.items,
    cart.restaurantId
  );

  cart.revision += 1;

  await cart.save();

  return {
    ...summary,
    revision: cart.revision
  };
}

// View the current cart
export async function viewCart(userId: string) {
  const cart = await getCart(userId);

  const summary = await calculateCart(
    userId,
    cart.items,
    cart.restaurantId ?? null
  );

  return {
    ...summary,
    revision: cart.revision
  };
}

// Update dish quantity
export async function updateCartItem(
  userId: string,
  dishId: string,
  quantity: number,
  expectedRevision?: number
) {
  validateQuantity(quantity);

  const cart = await getCart(userId);

  if (expectedRevision !== undefined && expectedRevision !== cart.revision) {
    throw new CartError(409, "Cart changed. View the cart again before editing.");
  }

  const item = cart.items.find(
    item => item.dishId === dishId
  );

  if (!item) {
    throw new CartError(
      404,
      "Item not found in cart"
    );
  }

  item.quantity = quantity;

  const summary = await calculateCart(
    userId,
    cart.items,
    cart.restaurantId ?? null
  );

  cart.revision += 1;

  await cart.save();

  return {
    ...summary,
    revision: cart.revision
  };
}

// Remove an item
export async function removeCartItem(
  userId: string,
  dishId: string
) {
  const cart = await getCart(userId);

  const index = cart.items.findIndex(
    item => item.dishId === dishId
  );

  if (index === -1) {
    throw new CartError(
      404,
      "Item not found in cart"
    );
  }

  cart.items.splice(index, 1);

  if (cart.items.length === 0) {
    cart.restaurantId = null;
  }

  cart.revision += 1;

  await cart.save();

  return viewCart(userId);
}

// Clear the entire cart
export async function clearCart(userId: string) {
  const cart = await getCart(userId);

  cart.items.splice(0, cart.items.length);
  cart.restaurantId = null;
  cart.revision += 1;

  await cart.save();

  return {
    success: true,
    message: "Cart cleared successfully",
    items: [],
    totalPrice: 0,
    totalItems: 0,
    revision: cart.revision
  };
}

// Validate the complete replacement before one version-checked save.
export async function swapCartItem(userId:string, oldId:string, newId:string, revision:number, expectedTotal:number) {
  const cart = await getCart(userId);
  const line = cart.items.find(i => i.dishId === oldId);
  if (!line || cart.revision !== revision || cart.items.some(i => i.dishId === newId)) {
    throw new CartError(409,"Cart changed or duplicate replacement. Request another suggestion.");
  }
  const dishes = await Dish.find({restaurant_id:cart.restaurantId,id:{$in:[oldId,newId]}}).lean();
  const original = dishes.find(d => d.id === oldId);
  const next = dishes.find(d => d.id === newId);
  if (!original || !next || next.spice_level >= original.spice_level ||
      next.veg_type !== original.veg_type || !next.allergens.every(a => original.allergens.includes(a))) {
    throw new CartError(409,"Milder replacement unavailable.");
  }
  line.dishId = newId;
  const summary = await calculateCart(userId,cart.items,cart.restaurantId ?? null);
  if (summary.exceedsBudget || summary.totalPrice !== expectedTotal) {
    throw new CartError(409,"Cart total changed or exceeds budget.");
  }
  cart.revision += 1;
  await cart.save();
  return {...summary,revision:cart.revision};
}
