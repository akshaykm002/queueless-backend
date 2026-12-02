import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { verifyAuthOrigin } from "../../middleware/verifyAuthOrigin.js";
import {
  loginController,
  logoutController,
  meController,
  refreshController,
  registerController,
} from "./auth.controller.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";

const authRoutes = Router();

authRoutes.post(
  "/register",
  verifyAuthOrigin,
  validateRequest(registerSchema),
  registerController
);
authRoutes.post(
  "/login",
  verifyAuthOrigin,
  validateRequest(loginSchema),
  loginController
);
authRoutes.post("/refresh", verifyAuthOrigin, refreshController);
authRoutes.post("/logout", verifyAuthOrigin, logoutController);
authRoutes.get("/me", authenticate, meController);

export default authRoutes;
