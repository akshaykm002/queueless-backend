import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorizeRole.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
  getOrganizationProfileController,
  updateOrganizationProfileController,
} from "./organization.controller.js";
import { organizationProfileUpdateSchema } from "./organization.schemas.js";

const organizationRoutes = Router();

organizationRoutes.get(
  "/me",
  authenticate,
  getOrganizationProfileController
);
organizationRoutes.patch(
  "/me",
  authenticate,
  authorizeRole("owner"),
  validateRequest(organizationProfileUpdateSchema),
  updateOrganizationProfileController
);

export default organizationRoutes;
