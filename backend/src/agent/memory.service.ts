import { createHash } from "node:crypto";

// Store only necessary recommendation details
export interface RecommendedDish {
  restaurantId: string;
  restaurantName: string;
  dishId: string;
  dishName: string;
  price: number;
  rating: number;
  eta: number;
  type: string;
  allergens: string[];
}

// Conversation memory structure
export interface ConversationMemory {
  recommendations: RecommendedDish[];
  selectedDishId?: string;
  lastRestaurantId?: string;
  lastOrderId?: string;
  lastUpdated: number;
}

// Memory expires after 30 minutes of inactivity
const MEMORY_TTL = 30 * 60 * 1000;

// Limit memory consumption
const MAX_SESSIONS = 1000;

// In-memory conversation storage
const sessions = new Map<
  string,
  ConversationMemory
>();

// Generate a session key without storing raw JWT tokens
function getSessionKey(token: string): string {

  if (!token || !token.trim()) {
    throw new Error("Authentication token required");
  }

  return createHash("sha256")
    .update(token.trim())
    .digest("hex");
}

// Create empty conversation memory
function createMemory(): ConversationMemory {
  return {
    recommendations: [],
    lastUpdated: Date.now()
  };
}

// Remove expired sessions
function cleanupExpiredSessions(): void {

  const now = Date.now();

  for (const [key, memory] of sessions) {

    if (now - memory.lastUpdated >= MEMORY_TTL) {
      sessions.delete(key);
    }
  }
}

// Retrieve or initialize conversation memory
function getSession(
  token: string
): ConversationMemory {

  cleanupExpiredSessions();

  const key = getSessionKey(token);

  let memory = sessions.get(key);

  if (!memory) {

    // Remove least recently accessed session
    if (sessions.size >= MAX_SESSIONS) {

      const oldestKey = sessions.keys().next().value;

      if (oldestKey !== undefined) {
        sessions.delete(oldestKey);
      }
    }

    memory = createMemory();
  }

  memory.lastUpdated = Date.now();

  // Refresh access order
  sessions.delete(key);
  sessions.set(key, memory);

  return memory;
}

// Save recommendations in displayed order
export function saveRecommendations(
  token: string,
  dishes: RecommendedDish[]
): void {

  const memory = getSession(token);

  memory.recommendations = structuredClone(
    dishes.slice(0, 10)
  );

  // Clear previous selection
  delete memory.selectedDishId;

  memory.lastUpdated = Date.now();
}

// Retrieve previous recommendations
export function getRecommendations(
  token: string
): RecommendedDish[] {

  const memory = getSession(token);

  return structuredClone(
    memory.recommendations
  );
}

// Retrieve a dish using its displayed position
// Example: position 2 means the second dish
export function getDishByPosition(
  token: string,
  position: number
): RecommendedDish | null {

  if (
    !Number.isInteger(position) ||
    position < 1
  ) {
    return null;
  }

  const memory = getSession(token);

  const dish = memory.recommendations[position - 1];

  return dish ? structuredClone(dish) : null;
}

// Remember the selected dish
export function saveSelectedDish(
  token: string,
  dishId: string
): void {

  const memory = getSession(token);

  const dish = memory.recommendations.find(
    item => item.dishId === dishId
  );

  if (!dish) {
    throw new Error(
      "Dish not found in current recommendations"
    );
  }

  memory.selectedDishId = dishId;

  memory.lastRestaurantId = dish.restaurantId;

  memory.lastUpdated = Date.now();
}

// Retrieve the selected dish
export function getSelectedDish(
  token: string
): RecommendedDish | null {

  const memory = getSession(token);

  const dish = memory.recommendations.find(
    item => item.dishId === memory.selectedDishId
  );

  return dish ? structuredClone(dish) : null;
}

// Remember the last viewed restaurant
export function saveLastRestaurant(
  token: string,
  restaurantId: string
): void {

  if (!/^R\d{3}$/.test(restaurantId)) {
    throw new Error("Invalid restaurant ID");
  }

  const memory = getSession(token);

  memory.lastRestaurantId = restaurantId;

  memory.lastUpdated = Date.now();
}

// Retrieve the last viewed restaurant
export function getLastRestaurant(
  token: string
): string | null {

  const memory = getSession(token);

  return memory.lastRestaurantId ?? null;
}

// Remember the latest successfully placed order
export function saveLastOrder(
  token: string,
  orderId: string
): void {

  if (
    !/^TWG-[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}$/.test(
      orderId
    )
  ) {
    throw new Error("Invalid order ID");
  }

  const memory = getSession(token);

  memory.lastOrderId = orderId;

  memory.lastUpdated = Date.now();
}

// Retrieve the latest order ID
export function getLastOrder(
  token: string
): string | null {

  const memory = getSession(token);

  return memory.lastOrderId ?? null;
}

// Clear only the recommendations
export function clearRecommendations(
  token: string
): void {

  const memory = getSession(token);

  memory.recommendations = [];

  delete memory.selectedDishId;

  memory.lastUpdated = Date.now();
}

// Clear complete conversation memory
export function clearConversationMemory(
  token: string
): void {

  const key = getSessionKey(token);

  sessions.delete(key);
}

// Automatically clean expired sessions
const cleanupTimer = setInterval(
  cleanupExpiredSessions,
  5 * 60 * 1000
);

cleanupTimer.unref();