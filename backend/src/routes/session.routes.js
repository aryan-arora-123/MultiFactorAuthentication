import { Router } from "express";
import { authMiddleware } from "../middleware/auth.js";
import { listSessions, revokeSessionById } from "../controllers/session.controller.js";

const router = Router();

router.use(authMiddleware);

router.get("/", listSessions);
router.post("/revoke/:id", revokeSessionById);

export default router;

