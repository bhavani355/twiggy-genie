import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      required: function (this: { isEvalUser: boolean }): boolean {
        return !this.isEvalUser;
      }
    },

    passwordHash: {
      type: String,
      select: false,
      required: function (this: { isEvalUser: boolean }): boolean {
        return !this.isEvalUser;
      }
    },

    city: {
      type: String,
      required: true,
      trim: true
    },

    address: {
      type: String,
      default: ""
    },

    lat: {
      type: Number,
      min: -90,
      max: 90
    },

    lng: {
      type: Number,
      min: -180,
      max: 180
    },

    diet: {
      type: String,
      enum: ["veg", "nonveg", "jain", "eggetarian"],
      required: true
    },

    allergens: {
      type: [String],
      default: []
    },

    budget: {
      type: Number,
      default: 500,
      min: 0
    },

    isEvalUser: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const User = mongoose.model("User", userSchema);