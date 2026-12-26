import express from "express";
import {
  createPrediction,
  getMatchLeaderboard,
} from "../controllers/prediction.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/:id/predictions", authenticate, createPrediction);
router.get("/:id/leaderboard", getMatchLeaderboard);

export default router;