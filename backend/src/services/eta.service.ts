interface Coordinates {
  lat: number;
  lng: number;
}

// Default city coordinates for evaluation profiles
const cityCoordinates: Record<string, Coordinates> = {
  Hyderabad: { lat: 17.3850, lng: 78.4867 },
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.0760, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.2090 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 }
};

// Convert degrees into radians
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

// Calculate distance using Haversine formula
export function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadius = 6371;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
    Math.cos(toRadians(lat2)) *
    Math.sin(dLng / 2) ** 2;

  const c = 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(Math.max(0, 1 - a))
  );

  return earthRadius * c;
}

// Get user delivery coordinates
export function getUserCoordinates(
  city: string,
  lat?: number | null,
  lng?: number | null
): Coordinates {

  if (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  ) {
    return { lat, lng };
  }

  const coordinates = cityCoordinates[city];

  if (!coordinates) {
    throw new Error("Unsupported delivery city");
  }

  return coordinates;
}

// Calculate estimated delivery time
export function calculateETA(
  restaurantLat: number,
  restaurantLng: number,
  userLat: number,
  userLng: number,
  prepMinutes: number
) {
  const distance = calculateDistance(
    restaurantLat,
    restaurantLng,
    userLat,
    userLng
  );

  const averageSpeed = 25;

  const travelMinutes = Math.ceil(
    (distance / averageSpeed) * 60
  );

  const totalMinutes = prepMinutes + travelMinutes;

  return {
    distance_km: Number(distance.toFixed(2)),
    prep_minutes: prepMinutes,
    travel_minutes: travelMinutes,
    eta_minutes: totalMinutes
  };
}