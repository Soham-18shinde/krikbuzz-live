import predictionRoutes from "./routes/prediction.routes.js";
import express from "express";
import cors from "cors";
import "dotenv/config";
import { createServer } from "node:http";
import chatRoutes from "./routes/chat.routes.js";
import authRoutes from "./routes/auth.routes.js";
import matchRoutes from "./routes/match.routes.js";
import { attachWebSocketServer } from "./services/websocket.service.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", chatRoutes);

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

const PORT = process.env.PORT || 5000;

const server = createServer(app);

attachWebSocketServer(server);

server.listen(PORT, () => {
  console.log(`Krikbuzz API running on port ${PORT}`);
  console.log(`WebSocket endpoint: ws://localhost:${PORT}/ws`);
});
