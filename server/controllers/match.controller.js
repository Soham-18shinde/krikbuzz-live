import {
  getAllMatches,
  getMatchById,
} from "../services/match.service.js";

export const getMatches = async (req, res) => {
  try {
    const matches = await getAllMatches();
    res.status(200).json(matches);
  } catch (error) {
    console.error("Get matches error:", error);
    res.status(500).json({ message: "Failed to fetch matches" });
  }
};

export const getMatch = async (req, res) => {
  try {
    const match = await getMatchById(req.params.id);

    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }

    res.status(200).json(match);
  } catch (error) {
    console.error("Get match error:", error);
    res.status(500).json({ message: "Failed to fetch match" });
  }
};