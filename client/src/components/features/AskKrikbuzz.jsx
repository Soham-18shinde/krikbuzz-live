
import { useState } from "react";
import { Bot, Send, User } from "lucide-react";
import { api } from "../../services/api";

const suggestions = [
  "What's the current score?",
  "How many wickets have fallen?",
  "What happened on the last ball?",
  "How many overs have been played?",
];

export default function AskKrikbuzz({ matchId }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const askQuestion = async (text) => {
    const value = text.trim();

    if (!value || loading) return;

    setQuestion("");
    setError("");
    setMessages((prev) => [
      ...prev,
      { role: "user", text: value },
    ]);
    setLoading(true);

    try {
      const data = await api(`/matches/${matchId}/ask`, {
        method: "POST",
        body: JSON.stringify({ question: value }),
      });

      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: data.answer },
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="feature-card ask-krikbuzz">
      <div className="feature-heading">
        <div>
          <span className="feature-eyebrow">MATCH INTELLIGENCE</span>
          <h2>Ask Krikbuzz</h2>
        </div>
        <Bot size={23} />
      </div>

      <p className="feature-description">
        Ask questions about this match and get answers based on recorded match data.
      </p>

      <div className="ask-suggestions">
        {suggestions.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => askQuestion(item)}
            disabled={loading}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="ask-messages">
        {messages.length === 0 && (
          <div className="ask-empty">
            <Bot size={28} />
            <p>Ask me anything about the ongoing match.</p>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`ask-message ${message.role}`}
          >
            <span className="ask-avatar">
              {message.role === "assistant" ? (
                <Bot size={16} />
              ) : (
                <User size={16} />
              )}
            </span>

            <p>{message.text}</p>
          </div>
        ))}

        {loading && (
          <div className="ask-loading">
            <Bot size={16} />
            Analyzing match data...
          </div>
        )}
      </div>

      {error && <p className="error-message">{error}</p>}

      <form
        className="ask-input-form"
        onSubmit={(event) => {
          event.preventDefault();
          askQuestion(question);
        }}
      >
        <input
          type="text"
          placeholder="Ask about this match..."
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={300}
          disabled={loading}
        />

        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Send question"
        >
          <Send size={17} />
        </button>
      </form>
    </section>
  );
}
