
import {
  submitPrediction,
  getLeaderboard,
} from "../services/prediction.service.js";
import { readPredictionInput } from "../services/prediction-rules.js";

export const createPrediction = async (req, res) => {
  try {
    const { inningsNumber, overNumber, bucket } = readPredictionInput(req.body ?? {});

    if (
      inningsNumber === undefined ||
      overNumber === undefined ||
      !bucket
    ) {
      return res.status(400).json({
        message: "innings, over and bucket are required",
      });
    }

    const prediction = await submitPrediction({
      userId: req.user.userId,
      matchId: req.params.id,
      inningsNumber: Number(inningsNumber),
      overNumber: Number(overNumber),
      bucket,
    });

    return res.status(201).json({
      message: "Prediction submitted successfully",
      prediction,
    });
  } catch (error) {
    const errors = {
      INVALID_BUCKET: [400, "Invalid prediction bucket"],
      INVALID_OVER: [400, "Invalid innings or over number"],
      MATCH_NOT_FOUND: [404, "Match not found"],
      INNINGS_NOT_FOUND: [404, "Innings not found"],
      MATCH_NOT_LIVE: [400, "Predictions are only available for live matches"],
      PREDICTION_LOCKED: [409, "Predictions are locked for this over"],
    };

    if (errors[error.message]) {
      const [status, message] = errors[error.message];

      return res.status(status).json({ message });
    }

    if (error.code === "P2002") {
      return res.status(409).json({
        message: "You have already predicted for this over",
      });
    }

    console.error("Prediction error:", error);

    return res.status(500).json({
      message: "Failed to submit prediction",
    });
  }
};

export const getMatchLeaderboard = async (req, res) => {
  try {
    const leaderboard = await getLeaderboard(req.params.id);

    return res.json({
      matchId: req.params.id,
      leaderboard,
    });
  } catch (error) {
    if (error.message === "MATCH_NOT_FOUND") {
      return res.status(404).json({ message: "Match not found" });
    }

    console.error("Leaderboard error:", error);

    return res.status(500).json({
      message: "Failed to fetch leaderboard",
    });
  }
};
