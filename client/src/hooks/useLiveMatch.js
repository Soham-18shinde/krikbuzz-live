import { useEffect, useState } from "react";
import { api } from "../services/api";
import { connectToMatch } from "../services/websocket";

export default function useLiveMatch(matchId, initialSince = 0) {
  const [balls, setBalls] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState("disconnected");
  const [loading, setLoading] = useState(true);
  const [incomingChat, setIncomingChat] = useState(null);

  useEffect(() => {
    if (!matchId || initialSince === null) return;
    let active = true, last = initialSince, socket = null, timer = null, retries = 0, recovering = false;
    const pending = new Map();
    setBalls([]);
    setLoading(true);
    setIncomingChat(null);

    const receive = entries => {
      if (!active) return;
      for (const ball of entries) if (ball.seq > last) pending.set(ball.seq, ball);
      const ready = [];
      while (pending.has(last + 1)) {
        const ball = pending.get(++last);
        pending.delete(last);
        ready.push(ball);
      }
      if (ready.length) setBalls(current => [...current, ...ready]);
    };

    const recover = async () => {
      if (recovering || !active) return;
      recovering = true;
      try {
        const data = await api(`/matches/${matchId}/balls?since=${last}`);
        receive(data.balls);
        if (active && pending.size && !pending.has(last + 1)) socket?.close();
      } catch {
        if (active) socket?.close();
      } finally { recovering = false; }
    };

    const connect = () => {
      if (!active) return;
      socket = connectToMatch(matchId, last, ball => {
        receive([ball]);
        if (pending.size) void recover();
      }, status => {
        if (!active) return;
        setConnectionStatus(status);
        if (status === "connected") retries = 0;
        if (status === "disconnected" && !timer) {
          timer = setTimeout(() => { timer = null; connect(); }, Math.min(1000 * 2 ** retries++, 10000));
        }
      }, message => { if (active) setIncomingChat(message); });
    };

    const start = async () => {
      try {
        const data = await api(`/matches/${matchId}/balls?since=${initialSince}`);
        receive(data.balls);
      } catch { /* WebSocket replay can recover the history. */ }
      if (active) { setLoading(false); connect(); }
    };
    void start();
    return () => {
      active = false;
      clearTimeout(timer);
      socket?.close();
      pending.clear();
    };
  }, [matchId, initialSince]);

  return { balls, connectionStatus, loading, incomingChat, lastSeq: balls.at(-1)?.seq ?? 0 };
}
