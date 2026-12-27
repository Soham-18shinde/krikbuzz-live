import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  CircleDot,
  LogOut,
  Menu,
  Moon,
  Sun,
  UserRound,
  X,
} from "lucide-react";

import { useAuth } from "../../context/auth-context";
import { useTheme } from "../../context/theme-context";

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="navbar">
      <Link to="/" className="brand" onClick={closeMenu}>
        <span className="brand-icon">
          <CircleDot size={21} strokeWidth={2.2} />
        </span>

        <span>
          KRIK<span className="brand-accent">BUZZ</span>
        </span>

        <span className="brand-live">LIVE</span>
      </Link>

      <nav className={`nav-links ${menuOpen ? "nav-links-open" : ""}`}>
        <NavLink to="/" end onClick={closeMenu}>
          Matches
        </NavLink>

        <a href="/#features" onClick={closeMenu}>
          Features
        </a>
      </nav>

      <div className="nav-actions">
        <button
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          type="button"
        >
          {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
        </button>

        <div className="nav-user">
          {user ? (
            <>
              <span className="nav-user-name">
                <UserRound size={16} />
                {user.name}
              </span>

              <button
                className="logout-button"
                onClick={logout}
                aria-label="Log out"
                title="Log out"
                type="button"
              >
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <button
              className="auth-nav-button"
              onClick={() => navigate("/login")}
              type="button"
            >
              Sign in
            </button>
          )}
        </div>

        <button
          className="mobile-menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          type="button"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
    </header>
  );
}