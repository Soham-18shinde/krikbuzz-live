import express from "express";
import { getScorecard } from "../services/scorecard.service.js";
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
router.get("/:id/scorecard", async (req, res) => {
  const cycle = req.query.cycle === undefined ? undefined : Number(req.query.cycle);
  const number = req.query.innings === undefined ? undefined : Number(req.query.innings);
  if ([cycle, number].some(n => n !== undefined && (!Number.isSafeInteger(n) || n < 1))) {
    return res.status(400).json({ message: "Invalid innings selection" });
  }
  try { return res.json(await getScorecard(req.params.id, cycle, number)); }
  catch (error) {
    if (["MATCH_NOT_FOUND", "INNINGS_NOT_FOUND"].includes(error.message)) {
      return res.status(404).json({ message: "Innings not found" });
    }
    return res.status(500).json({ message: "Scorecard unavailable" });
  }
});
router.post("/:id/ask", askMatch);
router.get("/:id", getMatch);

router.post(
  "/:id/simulate",
  authenticate,
  authorizeRole("ADMIN"),
  simulateDelivery
);

export default router;
