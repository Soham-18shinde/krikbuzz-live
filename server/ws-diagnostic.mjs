import WebSocket from "ws";

const ws = new WebSocket("ws://localhost:5000/ws?matchId=demo&since=0");

let count = 0;

ws.on("open", () => {
  console.log("CONNECTED");
});

ws.on("message", (data) => {
  count++;
  console.log("RAW MESSAGE " + count + ":");
  console.log(data.toString());

  if (count === 3) {
    ws.close();
  }
});

ws.on("error", (error) => {
  console.log("ERROR:", error.message);
});

ws.on("close", () => {
  console.log("CONNECTION CLOSED");
  process.exit(0);
});
