
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import { connectToMatch } from "../services/websocket";

export default function useLiveMatch(matchId) {
  const [balls, setBalls] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState("disconnected");
  const [loading, setLoading] = useState(false);

  const lastSeqRef = useRef(0);
  const socketRef = useRef(null);
  const retryTimerRef = useRef(null);
  const retryCountRef = useRef(0);
  const recoveryRef = useRef(false);
  const activeRef = useRef(false);

  const addBall = useCallback((ball) => {
    if (ball.seq <= lastSeqRef.current) return;

    if (ball.seq > lastSeqRef.current + 1) {
      if (!recoveryRef.current) {
        recoveryRef.current = true;

        api(`/matches/${matchId}/balls?since=${lastSeqRef.current}`)
          .then((missingBalls) => {
            missingBalls
              .sort((a, b) => a.seq - b.seq)
              .forEach((missingBall) => {
                if (missingBall.seq === lastSeqRef.current + 1) {
                  lastSeqRef.current = missingBall.seq;
                  setBalls((current) => [...current, missingBall]);
                }
              });

            if (ball.seq === lastSeqRef.current + 1) {
              lastSeqRef.current = ball.seq;
              setBalls((current) => [...current, ball]);
            }
          })
          .catch((error) => {
            console.error("Sequence recovery failed:", error);
            socketRef.current?.close();
          })
          .finally(() => {
            recoveryRef.current = false;
          });
      }
      return;
    }

    lastSeqRef.current = ball.seq;
    setBalls((current) => [...current, ball]);
  }, [matchId]);

  useEffect(() => {
    if (!matchId) return;

    activeRef.current = true;

    const loadHistory = async () => {
      setLoading(true);

      try {
        const history = await api(`/matches/${matchId}/balls?since=0`);

        if (!activeRef.current) return;

        setBalls(history);
        lastSeqRef.current = history.length
          ? Math.max(...history.map((ball) => ball.seq))
          : 0;
      } catch (error) {
        console.error("Failed to load ball history:", error);
      } finally {
        if (activeRef.current) setLoading(false);
      }
    };

    const connect = () => {
      if (!activeRef.current) return;

      const socket = connectToMatch(
        matchId,
        lastSeqRef.current,
        addBall,
        (status) => {
          if (!activeRef.current) return;

          setConnectionStatus(status);

          if (status === "connected") {
            retryCountRef.current = 0;
          }

          if (
            status === "disconnected" &&
            !retryTimerRef.current
          ) {
            const delay = Math.min(
              1000 * 2 ** retryCountRef.current,
              10000
            );

            retryCountRef.current += 1;

            retryTimerRef.current = setTimeout(() => {
              retryTimerRef.current = null;
              connect();
            }, delay);
          }
        }
      );

      socketRef.current = socket;
    };

    const start = async () => {
      await loadHistory();
      if (activeRef.current) connect();
    };

    start();

    return () => {
      activeRef.current = false;
      socketRef.current?.close();
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
      socketRef.current = null;
    };
  }, [matchId, addBall]);

  return {
    balls,
    connectionStatus,
    loading,
    lastSeq: lastSeqRef.current,
  };
}
