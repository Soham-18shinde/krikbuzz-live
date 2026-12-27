import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { startRealtimeBus, stopRealtimeBus, publishRealtime, takeSharedChatSlot } from "../services/realtime-bus.js";

test("shared realtime bus suppresses local echoes and uses the shared chat limiter", async () => {
  const messages = [], received = [];
  let handler, count = 0;
  const subscriber = {
    isOpen: false, on() {}, async connect() { this.isOpen = true; },
    async subscribe(_, callback) { handler = callback; }, destroy() { this.isOpen = false; },
  };
  const publisher = {
    isOpen: false, isReady: false, on() {},
    async connect() { this.isOpen = this.isReady = true; },
    duplicate() { return subscriber; },
    async publish(_, message) { messages.push(message); },
    async eval(_, options) {
      assert.equal(options.keys.length, 1);
      return ++count <= 5 ? 1 : 0;
    },
    destroy() { this.isOpen = this.isReady = false; },
  };
  startRealtimeBus({ onBall: b => received.push(b), onChat: c => received.push(c) },
    "redis://fixture", () => publisher);
  try {
    await setImmediate();
    const ball = { matchId: "demo", seq: 1 };
    publishRealtime("ball", ball);
    const event = JSON.parse(messages[0]);
    handler(messages[0]);
    assert.equal(received.length, 0);
    handler(JSON.stringify({ ...event, origin: "another-instance" }));
    assert.deepEqual(received, [ball]);
    for (let i = 0; i < 5; i++) assert.equal(await takeSharedChatSlot("fan"), true);
    await assert.rejects(takeSharedChatSlot("fan"), /CHAT_RATE_LIMIT/);
    publisher.isReady = false;
    await assert.rejects(takeSharedChatSlot("fan"), /CHAT_LIMITER_UNAVAILABLE/);
  } finally { stopRealtimeBus(); }
});
