
import { useEffect, useMemo, useState } from "react";
import { Send, MessageCircle } from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/auth-context";

export default function LiveChat({ matchId, incomingChats = [], connectionStatus }) {
  const { user } = useAuth();
  const [history, setHistory] = useState(null);
  const [sentMessages, setSentMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api(`/matches/${matchId}/chat`).then(result => {
      if (active) setHistory(result.messages || []);
    }).catch(err => {
      if (active) { setError(err.message); setHistory(previous => previous ?? []); }
    });
    return () => { active = false; };
  }, [matchId, connectionStatus]);

  const messages = useMemo(() => {
    const byId = new Map();
    for (const message of [...(history || []), ...incomingChats, ...sentMessages]) {
      if (message.matchId === matchId) byId.set(message.id, message);
    }
    return [...byId.values()].sort((a, b) =>
      new Date(a.createdAt) - new Date(b.createdAt) || a.id.localeCompare(b.id)).slice(-100);
  }, [history, incomingChats, sentMessages, matchId]);

  const sendMessage = async (event) => {
    event.preventDefault();

    const cleanText = text.trim();
    if (!cleanText || sending) return;

    setSending(true);
    setError("");

    try {
      const result = await api(`/matches/${matchId}/chat`, {
        method: "POST",
        body: JSON.stringify({ text: cleanText }),
      });

      setSentMessages(current => [...current, result.data].slice(-100));

      setText("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="feature-card live-chat-card">
      <div className="feature-heading">
        <div>
          <span className="feature-eyebrow">COMMUNITY</span>
          <h2>Live Chat</h2>
        </div>
        <MessageCircle size={22} />
      </div>

      <div className="chat-messages" aria-live="polite">
        {!history ? (
          <p>Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="chat-empty">
            No messages yet. Start the conversation!
          </p>
        ) : (
          messages.map((message) => (
            <div className="chat-message" key={message.id}>
              <div className="chat-message-header">
                <strong>{message.user?.name || "Fan"}</strong>
                <span>
                  {new Date(message.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p>{message.text}</p>
            </div>
          ))
        )}
      </div>

      {error && <p className="error-message">{error}</p>}

      <form className="chat-form" onSubmit={sendMessage}>
        <input
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={
            user ? "Share your thoughts..." : "Sign in to join the chat"
          }
          maxLength={500}
          disabled={!user || sending}
          aria-label="Chat message"
        />

        <button
          type="submit"
          disabled={!user || sending || !text.trim()}
          aria-label="Send message"
        >
          <Send size={18} />
        </button>
      </form>

      <p className="chat-limit">
        Maximum 500 characters · 5 messages per 10 seconds
      </p>
    </section>
  );
}
