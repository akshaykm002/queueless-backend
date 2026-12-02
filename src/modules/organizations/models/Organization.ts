import { model, Schema } from "mongoose";

const organizationStatuses = ["active", "suspended"] as const;

const normalizeSlug = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const organizationSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      set: normalizeSlug,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    status: {
      type: String,
      enum: organizationStatuses,
      default: "active",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

organizationSchema.index(
  { slug: 1 },
  { unique: true, name: "organization_slug_unique" }
);

const Organization = model("Organization", organizationSchema);

export default Organization;
