
const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:5000";

export const connectToMatch = (matchId, since, onBall, onStatus) => {
  const socket = new WebSocket(
    `${WS_URL}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`
  );

  socket.onopen = () => onStatus?.("connected");

  socket.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);

      if (message.type === "ball") {
        onBall(message.data);
      }
    } catch (error) {
      console.error("Invalid WebSocket message:", error);
    }
  };

  socket.onclose = () => onStatus?.("disconnected");
  socket.onerror = () => onStatus?.("error");

  return socket;
};
