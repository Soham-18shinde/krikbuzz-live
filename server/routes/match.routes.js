import express from "express";
import { askMatch } from "../controllers/ask.controller.js";
import {
  fetchMatchCommentary,
} from "../controllers/commentary.controller.js";

import {
  getMatches,
  getMatch,
} from "../controllers/match.controller.js";

import {
  getMatchBalls,
  simulateDelivery,
} from "../controllers/ball.controller.js";

import {
  authenticate,
  authorizeRole,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", getMatches);
router.get("/:id/balls", getMatchBalls);
router.get("/:id/commentary", fetchMatchCommentary);
router.post("/:id/ask", askMatch);
router.get("/:id", getMatch);

router.post(
  "/:id/simulate",
  authenticate,
  authorizeRole("ADMIN"),
  simulateDelivery
);

export default router;