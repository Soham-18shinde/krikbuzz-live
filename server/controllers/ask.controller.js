import { askMatchQuestion } from "../services/ask.service.js";

export const askMatch = async (req, res) => {
  try {
    const { question } = req.body;

    const result = await askMatchQuestion(
      req.params.id,
      question
    );

    return res.json(result);
  } catch (error) {
    if (error.message === "INVALID_QUESTION") {
      return res.status(400).json({
        message: "A valid question is required",
      });
    }

    if (error.message === "MATCH_NOT_FOUND") {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    console.error("Ask Krikbuzz error:", error);

    return res.status(500).json({
      message: "Failed to answer question",
    });
  }
};