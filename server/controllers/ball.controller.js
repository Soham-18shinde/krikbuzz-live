import {
  generateBallCommentary,
} from "../services/commentary.service.js";

import {
  addBall,
  getBallsSince,
} from "../services/ball.service.js";

import { broadcastBall } from "../services/websocket.service.js";

export const getMatchBalls = async (req, res) => {
  try {
    const since = Number(req.query.since ?? 0);

    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({ message: "Invalid sequence number" });
    }

    const balls = await getBallsSince(req.params.id, since);

    res.json(balls);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch deliveries" });
  }
};

export const simulateDelivery = async (req, res) => {
  try {
    const { inningsId, ...delivery } = req.body;

    if (!inningsId) {
      return res.status(400).json({ message: "inningsId is required" });
    }

    // Save delivery to PostgreSQL
    const ball = await addBall(req.params.id, inningsId, delivery);

    // Broadcast the saved delivery to connected fans
    broadcastBall(ball);
    // Generate commentary asynchronously without delaying the response
    void generateBallCommentary(ball.id);

    res.status(201).json({
      message: "Delivery recorded successfully",
      ball,
    });
  } catch (error) {
    if (error.message === "INNINGS_NOT_FOUND") {
      return res.status(404).json({ message: "Innings not found" });
    }

    if (error.message === "INVALID_DELIVERY") {
      return res.status(400).json({ message: "Invalid delivery data" });
    }

    console.error(error);
    res.status(500).json({ message: "Failed to record delivery" });
  }
};
