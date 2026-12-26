
const API_URL = (import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:5000/api" : "/api")).replace(/\/$/, "");

export const getToken = () => localStorage.getItem("krikbuzz_token");

export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem("krikbuzz_user"));
  } catch {
    return null;
  }
};

export const api = async (endpoint, options = {}) => {
  const token = getToken();

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }

  return data;
};

export const login = async (email, password) => {
  const data = await api("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  localStorage.setItem("krikbuzz_token", data.token);
  localStorage.setItem("krikbuzz_user", JSON.stringify(data.user));

  return data;
};

export const signup = async (name, email, password) => {
  const data = await api("/auth/signup", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });

  localStorage.setItem("krikbuzz_token", data.token);
  localStorage.setItem("krikbuzz_user", JSON.stringify(data.user));

  return data;
};

export const logout = () => {
  localStorage.removeItem("krikbuzz_token");
  localStorage.removeItem("krikbuzz_user");
};
