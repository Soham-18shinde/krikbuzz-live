
import { useCallback, useEffect, useState } from "react";
import { Send, MessageCircle } from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

export default function LiveChat({ matchId, incomingChat, connectionStatus }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadMessages = useCallback(async () => {
    try {
      const result = await api(`/matches/${matchId}/chat`);
      setMessages(result.messages || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    setLoading(true);
    loadMessages();

  }, [loadMessages, connectionStatus]);

  useEffect(() => {
    if (!incomingChat || incomingChat.matchId !== matchId) return;
    setMessages(current => current.some(m => m.id === incomingChat.id) ? current : [...current, incomingChat].slice(-100));
  }, [incomingChat, matchId]);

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

      setMessages((current) => {
        const exists = current.some(
          (message) => message.id === result.data.id
        );

        return exists ? current : [...current, result.data];
      });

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
        {loading ? (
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
