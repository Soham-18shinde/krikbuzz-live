import {
  getMatchCommentary,
} from "../services/commentary.service.js";

export const fetchMatchCommentary = async (req, res) => {
  try {
    const commentary = await getMatchCommentary(req.params.id);

    return res.json({ commentary });
  } catch (error) {
    console.error("Commentary fetch error:", error);

    return res.status(500).json({
      message: "Failed to fetch match commentary",
    });
  }
};