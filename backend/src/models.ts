import mongoose from "mongoose";

const restaurantSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    city: { type: String, required: true, index: true },
    cuisine: { type: String, required: true },
    description: { type: String, required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    rating: { type: Number, required: true },
    open_hours: { type: String, required: true },
    is_open: { type: Boolean, required: true },
    price_band: { type: Number, required: true }
  },
  { versionKey: false, id: false }
);

const dishSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },

    restaurant_id: {
      type: String,
      required: true,
      index: true
    },

    name: { type: String, required: true },

    veg_type: {
      type: String,
      enum: ["veg", "egg", "nonveg"],
      required: true
    },

    jain_friendly: { type: Boolean, required: true },

    spice_level: {
      type: Number,
      required: true,
      min: 1,
      max: 5
    },

    allergens: {
      type: [String],
      required: true,
      default: undefined
    },

    price: { type: Number, required: true, min: 0 },
    prep_minutes: { type: Number, required: true },
    rating: { type: Number, required: true }
  },
  { versionKey: false, id: false }
);

export const Restaurant = mongoose.model(
  "Restaurant",
  restaurantSchema
);

export const Dish = mongoose.model(
  "Dish",
  dishSchema
);