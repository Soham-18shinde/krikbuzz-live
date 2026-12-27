import {
  sendChatMessage,
  getChatMessages,
} from "../services/chat.service.js";
import { broadcastChat } from "../services/websocket.service.js";

export const createChatMessage = async (req, res) => {
  try {
    const message = await sendChatMessage({
      userId: req.user.userId,
      matchId: req.params.id,
      text: req.body.text,
    });
    broadcastChat(message);

    return res.status(201).json({
      message: "Chat message sent successfully",
      data: message,
    });
  } catch (error) {
    const errors = {
      CHAT_RATE_LIMIT: [429, "You can send only 5 messages every 10 seconds"],
      CHAT_LIMITER_UNAVAILABLE: [503, "Chat is temporarily unavailable"],
      INVALID_CHAT_MESSAGE: [400, "Message must contain 1–500 characters"],
      MATCH_NOT_FOUND: [404, "Match not found"],
      CHAT_BLOCKED: [422, "Message blocked by content moderation"],
      MODERATION_UNAVAILABLE: [503, "Content moderation is temporarily unavailable"],
    };

    if (errors[error.message]) {
      const [status, message] = errors[error.message];
      return res.status(status).json({ message });
    }

    console.error("Chat error:", error);
    return res.status(500).json({ message: "Failed to send chat message" });
  }
};

export const fetchChatMessages = async (req, res) => {
  try {
    const messages = await getChatMessages(req.params.id);
    return res.json({ messages });
  } catch (error) {
    if (error.message === "MATCH_NOT_FOUND") {
      return res.status(404).json({ message: "Match not found" });
    }

    console.error("Chat history error:", error);
    return res.status(500).json({ message: "Failed to fetch chat messages" });
  }
};
