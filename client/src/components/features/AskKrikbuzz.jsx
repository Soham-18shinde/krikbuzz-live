
import { useEffect, useRef, useState } from "react";
import { Bot, Mic, Send, User, Volume2 } from "lucide-react";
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
  const [listening, setListening] = useState(false);
  const recognition = useRef(null);
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

  useEffect(() => () => {
    recognition.current?.abort();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const toggleVoice = () => {
    if (listening) { recognition.current?.stop(); return; }
    const session = new SpeechRecognition();
    recognition.current = session;
    session.lang = "en-IN";
    session.interimResults = false;
    session.onresult = event => setQuestion(event.results[0][0].transcript.slice(0, 300));
    session.onerror = () => { setListening(false); setError("Voice input is unavailable. Please type your question."); };
    session.onend = () => setListening(false);
    try { session.start(); setListening(true); setError(""); }
    catch { setListening(false); setError("Voice input is unavailable. Please type your question."); }
  };

  const speak = text => {
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  };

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

      <div className="ask-messages" aria-live="polite">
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
            {message.role === "assistant" && canSpeak && <button type="button" className="ask-speak"
              onClick={() => speak(message.text)} aria-label="Read answer aloud"><Volume2 size={16} /></button>}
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
          aria-label="Ask about this match"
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
      {(SpeechRecognition || canSpeak) && <div className="ask-voice-controls">
        {SpeechRecognition && <button type="button" onClick={toggleVoice} disabled={loading} aria-pressed={listening}>
          <Mic size={15} /> {listening ? "Stop listening" : "Voice input"}
        </button>}
        {canSpeak && <button type="button" onClick={() => window.speechSynthesis.cancel()}>Stop playback</button>}
        {SpeechRecognition && <small>Voice input may use your browser’s online speech service.</small>}
      </div>}
    </section>
  );
}
