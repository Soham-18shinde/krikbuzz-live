import { randomUUID } from "node:crypto";
import { createClient } from "redis";

const origin = randomUUID();
const channel = "krikbuzz:realtime";
let publisher, subscriber;
let configured = Boolean(process.env.REDIS_URL);

// Redis time keeps the rolling window consistent across application instances.
const chatSlotScript = `
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - 10000)
if redis.call('ZCARD', KEYS[1]) >= 5 then return 0 end
redis.call('ZADD', KEYS[1], now, ARGV[1])
redis.call('PEXPIRE', KEYS[1], 10000)
return 1
`;

export function startRealtimeBus({ onBall, onChat }, url = process.env.REDIS_URL, makeClient = createClient) {
  if (!url || publisher) return;
  configured = true;
  publisher = makeClient({ url });
  subscriber = publisher.duplicate();
  for (const client of [publisher, subscriber]) {
    client.on("error", () => console.warn("Redis connection unavailable; reconnecting."));
  }
  void (async () => {
    try {
      await Promise.all([publisher.connect(), subscriber.connect()]);
      await subscriber.subscribe(channel, raw => {
        try {
          const event = JSON.parse(raw);
          if (event.origin === origin) return;
          if (event.type === "ball") onBall(event.data);
          if (event.type === "chat") onChat(event.data);
        } catch { console.warn("Invalid realtime event."); }
      });
    } catch { console.warn("Redis realtime bus could not start."); }
  })();
}

export function publishRealtime(type, data) {
  if (!publisher?.isReady) return;
  void publisher.publish(channel, JSON.stringify({ origin, type, data }))
    .catch(() => console.warn("Redis event publish failed."));
}

export async function takeSharedChatSlot(userId) {
  if (!configured) return false;
  if (!publisher?.isReady) throw new Error("CHAT_LIMITER_UNAVAILABLE");
  let accepted;
  try {
    accepted = await publisher.eval(chatSlotScript, {
      keys: [`krikbuzz:chat:window:${userId}`], arguments: [randomUUID()],
    });
  } catch { throw new Error("CHAT_LIMITER_UNAVAILABLE"); }
  if (!accepted) throw new Error("CHAT_RATE_LIMIT");
  return true;
}

export function stopRealtimeBus() {
  for (const client of [publisher, subscriber]) {
    if (client?.isOpen) client.destroy();
  }
  publisher = subscriber = undefined;
  configured = Boolean(process.env.REDIS_URL);
}
