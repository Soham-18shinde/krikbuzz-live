
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, CircleDot, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/auth-context";

export default function AuthPage() {
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const { login, signup, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTo = location.state?.from || "/";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    try {
      if (isSignup) {
        await signup(name.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }

      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || "Authentication failed");
    }
  };

  const switchMode = () => {
    setIsSignup((current) => !current);
    setError("");
    setPassword("");
  };

  return (
    <main className="auth-page">
      <Link to="/" className="auth-brand">
        <span className="brand-icon"><CircleDot size={23} /></span>
        <span>KRIK<span className="brand-accent">BUZZ</span></span>
        <span className="brand-live">LIVE</span>
      </Link>

      <div className="auth-layout">
      <aside className="auth-intro">
        <span className="eyebrow">Krikbuzz fan clubhouse</span>
        <h2>Follow the game, ball by ball.</h2>
        <p>Make predictions, follow live scores and join the match conversation.</p>
        <div className="auth-intro-rule" aria-hidden="true" />
      </aside>
      <section className="auth-card">
        <div className="auth-heading">
          <span className="section-kicker">YOUR CRICKET COMMUNITY</span>
          <h1>{isSignup ? "Join the game." : "Welcome back."}</h1>
          <p>
            {isSignup
              ? "Create your account and become part of every moment."
              : "Sign in to predict, compete and connect with fans."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {isSignup && (
            <label>
              Full name
              <input
                type="text"
                placeholder="Enter your name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={80}
                autoComplete="name"
                required
              />
            </label>
          )}

          <label>
            Email address
            <input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>

          <label>
            Password
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={isSignup ? "new-password" : "current-password"}
                minLength={isSignup ? 8 : undefined}
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {isSignup && (
              <span className="input-hint">Minimum 8 characters.</span>
            )}
          </label>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : isSignup
                ? "Create account"
                : "Sign in"}
            {!loading && <ArrowRight size={17} />}
          </button>
        </form>

        <div className="auth-switch">
          {isSignup ? "Already have an account?" : "New to Krikbuzz?"}
          <button type="button" onClick={switchMode}>
            {isSignup ? "Sign in" : "Create account"}
          </button>
        </div>
      </section>
      </div>

      <p className="auth-footer">
        KRIKBUZZ LIVE · Every ball. Every moment.
      </p>
    </main>
  );
}
