import { model, Schema } from "mongoose";

export const userRoles = ["owner", "admin", "staff"] as const;
export const userStatuses = ["active", "disabled"] as const;

const userSchema = new Schema(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: userRoles,
      required: true,
    },
    status: {
      type: String,
      enum: userStatuses,
      default: "active",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ email: 1 }, { unique: true, name: "user_email_unique" });
userSchema.index(
  { organizationId: 1, role: 1 },
  { name: "user_organization_role" }
);

const User = model("User", userSchema);

export default User;
