import type { RequestHandler } from "express";
import { AppError } from "../../shared/errors/AppError.js";
import {
  getOrganizationProfile,
  updateOrganizationProfile,
  type OrganizationProfile,
} from "./organization.service.js";
import type { OrganizationProfileUpdateInput } from "./organization.schemas.js";

interface OrganizationProfileResponse {
  success: true;
  data: OrganizationProfile;
}

const getAuthenticatedOrganizationId = (req: Parameters<RequestHandler>[0]) => {
  const organizationId = req.auth?.organizationId;

  if (!organizationId) {
    throw new AppError("Authentication required", 401);
  }

  return organizationId;
};

export const getOrganizationProfileController: RequestHandler<
  Record<string, string>,
  OrganizationProfileResponse
> = async (req, res) => {
  const profile = await getOrganizationProfile(
    getAuthenticatedOrganizationId(req)
  );

  res.json({ success: true, data: profile });
};

export const updateOrganizationProfileController: RequestHandler<
  Record<string, string>,
  OrganizationProfileResponse,
  OrganizationProfileUpdateInput
> = async (req, res) => {
  const profile = await updateOrganizationProfile(
    getAuthenticatedOrganizationId(req),
    req.body
  );

  res.json({ success: true, data: profile });
};
