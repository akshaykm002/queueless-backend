import { model, Schema } from "mongoose";

export const branchStatuses = ["active", "inactive"] as const;

const addressSchema = new Schema(
  {
    line1: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    line2: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    city: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    region: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    postalCode: {
      type: String,
      trim: true,
      maxlength: 32,
    },
    country: {
      type: String,
      trim: true,
      maxlength: 100,
    },
  },
  { _id: false }
);

const contactSchema = new Schema(
  {
    phone: {
      type: String,
      trim: true,
      maxlength: 32,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
  },
  { _id: false }
);

const branchSchema = new Schema(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    address: {
      type: addressSchema,
      default: undefined,
    },
    contact: {
      type: contactSchema,
      default: undefined,
    },
    status: {
      type: String,
      enum: branchStatuses,
      default: "active",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

branchSchema.index(
  { organizationId: 1, status: 1, name: 1 },
  { name: "branch_organization_status_name" }
);

const Branch = model("Branch", branchSchema);

export default Branch;
