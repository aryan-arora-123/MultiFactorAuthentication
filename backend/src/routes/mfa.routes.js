import { Router } from "express";
import {
  getStatus,
  startSetup,
  verifySetup,
  disable,
  verifyLogin,
  requestReset,
  confirmReset,
} from "../controllers/mfa.controller.js";
import { authMiddleware } from "../middleware/auth.js";

const router = Router();

router.get("/status", authMiddleware, getStatus);
router.post("/setup", authMiddleware, startSetup);
router.post("/verify-setup", authMiddleware, verifySetup);
router.post("/disable", authMiddleware, disable);

router.post("/verify-login", verifyLogin);

router.post("/reset/request", requestReset);
router.post("/reset/confirm", confirmReset);

export default router;

