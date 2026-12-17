import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import {
  ACTIVITY_LEVELS,
  DIETARY_PREFERENCES,
  FITNESS_GOALS,
  HEIGHT_UNITS,
  SEX_VALUES,
  VOLUME_UNITS,
  WEIGHT_DIRECTIONS,
  WEIGHT_UNITS,
} from "../config/userOptions.js";
import { hashPassword } from "../utils/password.js";

export const USER_STATUSES = ["active", "suspended", "deactivated"];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    password: { type: String, required: true, select: false },
    status: {
      type: String,
      enum: USER_STATUSES,
      default: "active",
      index: true,
    },
    // Bump this number to invalidate every existing session for the user.
    tokenVersion: { type: Number, default: 0 },
    onboardingCompleted: { type: Boolean, default: false },
    // Daily water target history: the target for a day is the latest entry on or before it (see hydrationService).
    hydrationTargets: {
      type: [
        new mongoose.Schema(
          {
            effectiveFrom: {
              type: String,
              required: true,
              match: /^\d{4}-\d{2}-\d{2}$/,
            },
            ml: { type: Number, required: true, min: 500, max: 10000 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // All profile fields are optional (data minimisation); they are used by
    // the nutrition-target calculator in Phase 4.
    profile: {
      dateOfBirth: Date,
      sex: { type: String, enum: SEX_VALUES },
      heightCm: { type: Number, min: 50, max: 250 },
      weightKg: { type: Number, min: 20, max: 500 },
      activityLevel: { type: String, enum: ACTIVITY_LEVELS },
      fitnessGoal: { type: String, enum: FITNESS_GOALS },
      weightDirection: { type: String, enum: WEIGHT_DIRECTIONS },
      dietaryPreferences: {
        type: [{ type: String, enum: DIETARY_PREFERENCES }],
        default: [],
      },
      workoutsPerWeek: { type: Number, min: 0, max: 14 },
    },
    preferences: {
      weightUnit: { type: String, enum: WEIGHT_UNITS, default: "kg" },
      heightUnit: { type: String, enum: HEIGHT_UNITS, default: "cm" },
      volumeUnit: { type: String, enum: VOLUME_UNITS, default: "ml" },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        delete ret.password;
        delete ret.tokenVersion;
        delete ret.hydrationTargets;
        return ret;
      },
    },
  },
);

userSchema.pre("save", async function () {
  if (this.isModified("password"))
    this.password = await hashPassword(this.password);
});

// Needs the password field: query with .select('+password') first.
userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

export default mongoose.model("User", userSchema);
