import { Types } from "mongoose";
import { AppError } from "../../shared/errors/AppError.js";
import Organization from "./models/Organization.js";
import type { OrganizationProfileUpdateInput } from "./organization.schemas.js";

export interface OrganizationProfile {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended";
  createdAt: Date;
  updatedAt: Date;
}

const toOrganizationProfile = (organization: {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  status: "active" | "suspended";
  createdAt: Date;
  updatedAt: Date;
}): OrganizationProfile => ({
  id: organization._id.toString(),
  name: organization.name,
  slug: organization.slug,
  status: organization.status,
  createdAt: organization.createdAt,
  updatedAt: organization.updatedAt,
});

export const getOrganizationProfile = async (
  organizationId: string
): Promise<OrganizationProfile> => {
  const organization = await Organization.findById(organizationId)
    .select("_id name slug status createdAt updatedAt")
    .lean();

  if (!organization) {
    throw new AppError("Organization not found", 404);
  }

  return toOrganizationProfile(organization);
};

export const updateOrganizationProfile = async (
  organizationId: string,
  input: OrganizationProfileUpdateInput
): Promise<OrganizationProfile> => {
  const organization = await Organization.findOneAndUpdate(
    { _id: organizationId },
    { $set: { name: input.name } },
    { returnDocument: "after", runValidators: true }
  )
    .select("_id name slug status createdAt updatedAt")
    .lean();

  if (!organization) {
    throw new AppError("Organization not found", 404);
  }

  return toOrganizationProfile(organization);
};
