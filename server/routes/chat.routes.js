import express from "express";
import {
  createChatMessage,
  fetchChatMessages,
} from "../controllers/chat.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/:id/chat", fetchChatMessages);
router.post("/:id/chat", authenticate, createChatMessage);

export default router;