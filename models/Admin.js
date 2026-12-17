import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { PERMISSIONS, ROLES } from "../config/permissions.js";
import { hashPassword } from "../utils/password.js";

// Admins live in their own collection. A normal User can never become an admin.
const adminSchema = new mongoose.Schema(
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
    role: { type: String, enum: Object.values(ROLES), required: true },
    // Individual overrides on top of the role defaults (see permissionService).
    grantedPermissions: {
      type: [{ type: String, enum: [...PERMISSIONS] }],
      default: [],
    },
    revokedPermissions: {
      type: [{ type: String, enum: [...PERMISSIONS] }],
      default: [],
    },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: Date,
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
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
        return ret;
      },
    },
  },
);

adminSchema.index({ role: 1, isActive: 1 });

adminSchema.pre("save", async function () {
  if (this.isModified("password"))
    this.password = await hashPassword(this.password);
});

// Needs the password field: query with .select('+password') first.
adminSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

export default mongoose.model("Admin", adminSchema);
