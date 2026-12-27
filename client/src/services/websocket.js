
const WS_URL = import.meta.env.VITE_WS_URL || (import.meta.env.DEV
  ? "ws://localhost:5000"
  : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`);

export const connectToMatch = (matchId, since, onBall, onStatus, onChat) => {
  const baseUrl = WS_URL.replace(/\/$/, "");

  const socket = new WebSocket(
    `${baseUrl}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`
  );

  socket.onopen = () => onStatus?.("connected");

  socket.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);

      if (message.type === "ball") {
        const ball = { ...message };
        delete ball.type;
        // Accept the previous envelope during a rolling backend deployment.
        onBall(ball.seq === undefined ? message.data : ball);
      }
      if (message.type === "chat") onChat?.(message.data);
    } catch (error) {
      console.error("Invalid WebSocket message:", error);
    }
  };

  socket.onclose = (event) => {
    console.warn("WebSocket closed:", event.code, event.reason);
    onStatus?.("disconnected");
  };

  socket.onerror = (error) => {
    console.error("WebSocket error:", error);
    onStatus?.("error");
  };

  return socket;
};
