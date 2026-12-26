import WebSocket from "ws";

const ws = new WebSocket(
  "ws://localhost:5000/ws?matchId=cmy2n3xdu00001ovh0vtw40nf&since=21"
);

let received = 0;

ws.on("open", () => console.log("WebSocket connected"));

ws.on("message", (data) => {
  const message = JSON.parse(data.toString());

  console.log("Received sequence:", message.type === "ball" ? message.seq : undefined);

  received++;

  if (received === 3) {
    console.log("PASS: All 3 missed deliveries received.");
    ws.close();
    process.exit(0);
  }
});

ws.on("error", (err) => {
  console.error("WebSocket error:", err.message);
  process.exit(1);
});

setTimeout(() => {
  console.log("FAIL: Received only", received, "messages.");
  ws.close();
  process.exit(1);
}, 5000);
