export function createChatLimiter(clock = Date.now) {
  const times = new Map();
  const windowMs = 10000;
  const prune = () => {
    const now = clock();
    for (const [user, entries] of times) {
      const recent = entries.filter(t => now - t < windowMs);
      if (recent.length) times.set(user, recent);
      else times.delete(user);
    }
  };
  const check = user => {
    const now = clock();
    const recent = (times.get(user) || []).filter(t => now - t < windowMs);
    if (recent.length >= 5) throw new Error("CHAT_RATE_LIMIT");
    recent.push(now);
    times.set(user, recent);
  };
  return { check, prune };
}
