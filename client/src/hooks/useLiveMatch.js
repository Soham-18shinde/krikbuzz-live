import { useEffect, useState } from "react";
import { api } from "../services/api";
import { connectToMatch } from "../services/websocket";

const emptySession = (matchId, since) => ({
  matchId, since, balls: [], connectionStatus: "disconnected", loading: true, incomingChats: [],
});

export default function useLiveMatch(matchId, initialSince = 0) {
  const [session, setSession] = useState(null);

  useEffect(() => {
    if (!matchId || initialSince === null) return;
    let active = true, last = initialSince, socket = null, timer = null, retries = 0, recovering = false;
    const pending = new Map();
    const update = change => {
      if (!active) return;
      setSession(current => {
        const state = current?.matchId === matchId && current.since === initialSince
          ? current : emptySession(matchId, initialSince);
        return { ...state, ...change(state) };
      });
    };

    const receive = entries => {
      if (!active) return;
      for (const ball of entries) if (ball.seq > last) pending.set(ball.seq, ball);
      const ready = [];
      while (pending.has(last + 1)) {
        const ball = pending.get(++last);
        pending.delete(last);
        ready.push(ball);
      }
      if (ready.length) update(state => ({ balls: [...state.balls, ...ready] }));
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
        update(() => ({ connectionStatus: status }));
        if (status === "connected") retries = 0;
        if (status === "disconnected" && !timer) {
          timer = setTimeout(() => { timer = null; connect(); }, Math.min(1000 * 2 ** retries++, 10000));
        }
      }, message => update(state => ({
        incomingChats: [...state.incomingChats.filter(m => m.id !== message.id), message].slice(-100),
      })));
    };

    const start = async () => {
      try {
        const data = await api(`/matches/${matchId}/balls?since=${initialSince}`);
        receive(data.balls);
      } catch { /* WebSocket replay can recover the history. */ }
      if (active) { update(() => ({ loading: false })); connect(); }
    };
    void start();
    return () => {
      active = false;
      clearTimeout(timer);
      socket?.close();
      pending.clear();
    };
  }, [matchId, initialSince]);

  const state = session?.matchId === matchId && session.since === initialSince
    ? session : emptySession(matchId, initialSince);
  return { ...state, incomingChat: state.incomingChats.at(-1) ?? null, lastSeq: state.balls.at(-1)?.seq ?? 0 };
}
