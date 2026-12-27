import predictionRoutes from "./routes/prediction.routes.js";
import express from "express";
import cors from "cors";
import "dotenv/config";
import { createServer } from "node:http";
import chatRoutes from "./routes/chat.routes.js";
import authRoutes from "./routes/auth.routes.js";
import matchRoutes from "./routes/match.routes.js";
import { attachWebSocketServer, broadcastBall, broadcastChatLocal } from "./services/websocket.service.js";
import { startRealtimeBus, stopRealtimeBus } from "./services/realtime-bus.js";
import { startDemoSimulator, stopDemoSimulator } from "./services/demo-simulator.service.js";
import prisma from "./config/db.js";
import { startCommentaryWorker, stopCommentaryWorker } from "./services/commentary.service.js";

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

const webSocketServer = attachWebSocketServer(server);

server.listen(PORT, () => {
  console.log(`Krikbuzz API running on port ${PORT}`);
  startDemoSimulator();
  startCommentaryWorker();
  startRealtimeBus({ onBall: broadcastBall, onChat: broadcastChatLocal });
});

const shutdown = () => {
  stopDemoSimulator();
  stopCommentaryWorker();
  stopRealtimeBus();
  for (const client of webSocketServer.clients) client.terminate();
  webSocketServer.close();
  server.close(() => { void prisma.$disconnect(); });
};
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
