import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { act, createElement, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { useInterviewSocket } from "../useInterviewSocket.ts";
import { useAudioPlayer } from "../useAudioPlayer.ts";
import { useAudioRecorder } from "../useAudioRecorder.ts";

let dom;
let roots;
let sockets;
let restoreProperties;

function stub(object, key, value) {
  const original = Object.getOwnPropertyDescriptor(object, key);
  Object.defineProperty(object, key, { configurable: true, writable: true, value });
  restoreProperties.push(() => {
    if (original) Object.defineProperty(object, key, original);
    else delete object[key];
  });
}

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;
  readyState = 0;
  sent = [];
  constructor(url) { this.url = url; sockets.push(this); }
  send(data) { this.sent.push(data); }
  close() { this.readyState = 3; }
  receive(data) { this.onmessage?.({ data: JSON.stringify(data) }); }
  serverClose(code) {
    this.readyState = 3;
    this.onclose?.({ code, reason: "", wasClean: true });
  }
  accept() {
    // Model the backend's latest authenticated connection wins policy.
    for (const old of sockets) {
      if (old !== this && old.url === this.url && old.readyState === 1) old.serverClose(4409);
    }
    this.readyState = 1;
    this.onopen?.();
    this.receive({ type: "SESSION_READY", state: "INTRODUCTION" });
  }
}

beforeEach((t) => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost:3000" });
  roots = [];
  sockets = [];
  restoreProperties = [];
  stub(globalThis, "window", dom.window);
  stub(globalThis, "document", dom.window.document);
  stub(globalThis, "navigator", dom.window.navigator);
  stub(globalThis, "WebSocket", FakeWebSocket);
  stub(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
  t.mock.timers.enable({ apis: ["setTimeout"] });
});

afterEach(async () => {
  for (const root of roots) await act(() => root.unmount());
  dom.window.close();
  for (const restore of restoreProperties.reverse()) restore();
});

async function mountHook(useHook, props = {}) {
  let value;
  const root = createRoot(document.createElement("div"));
  roots.push(root);
  function Probe(options) { value = useHook(options); return null; }
  async function render(options) {
    await act(() => root.render(createElement(StrictMode, null, createElement(Probe, options))));
  }
  await render(props);
  return { get value() { return value; }, render };
}

const options = { sessionId: "session-1", token: "token" };

test("two tabs stop ping-pong and only an explicit takeover reconnects", async (t) => {
  let stopped = 0;
  const first = await mountHook(useInterviewSocket, {
    ...options, onSessionSuperseded: () => stopped++,
  });
  await act(() => t.mock.timers.tick(0));
  await act(() => sockets[0].accept());
  await act(() => first.value.sendText("answer before takeover"));
  const second = await mountHook(useInterviewSocket, options);
  await act(() => t.mock.timers.tick(0));
  await act(() => sockets[1].accept());
  assert.equal(first.value.status, "SUPERSEDED");
  assert.equal(second.value.status, "CONNECTED");
  assert.equal(stopped, 1);
  await act(() => t.mock.timers.tick(120_000));
  assert.equal(sockets.length, 2);

  // Token refresh/effect re-execution cannot take ownership implicitly.
  await first.render({ ...options, token: "refreshed" });
  await act(() => t.mock.timers.tick(0));
  assert.equal(sockets.length, 2);
  await first.render(options);
  await act(() => t.mock.timers.tick(0));
  await act(() => first.value.reconnect());
  await act(() => sockets[2].accept());
  assert.equal(first.value.status, "CONNECTED");
  assert.equal(second.value.status, "SUPERSEDED");
  await act(() => sockets[2].receive({
    type: "SESSION_READY", isReconnect: true,
    transcripts: [
      { id: "1", speaker: "CANDIDATE", content: "answer before takeover" },
      { id: "2", speaker: "AI", content: "question asked in other tab" },
    ],
  }));
  assert.deepEqual(first.value.messages.map((message) => message.text), [
    "answer before takeover", "question asked in other tab",
  ]);
  await act(() => t.mock.timers.tick(120_000));
  assert.equal(sockets.length, 3);
});

for (const signal of [4000, 4409, "ERROR-4000", "ERROR-4009", "ERROR-4409"]) {
  test(`replacement signal ${signal} stops callbacks, sends, and reconnect`, async (t) => {
    let stopped = 0;
    let chunks = 0;
    const hook = await mountHook(useInterviewSocket, {
      ...options,
      onSessionSuperseded: () => stopped++,
      onAiAudioChunk: () => chunks++,
    });
    await act(() => t.mock.timers.tick(0));
    const ws = sockets[0];
    await act(() => ws.accept());
    const lateMessage = ws.onmessage;
    await act(() => {
      if (typeof signal === "number") ws.serverClose(signal);
      else ws.receive({ type: "ERROR", code: Number(signal.split("-")[1]) });
    });
    await act(() => {
      lateMessage({ data: new ArrayBuffer(8) });
      lateMessage({ data: JSON.stringify({ type: "SESSION_READY" }) });
      hook.value.sendComplete();
      hook.value.sendAudioChunk(new ArrayBuffer(8));
      hook.value.sendText("stale answer");
      t.mock.timers.tick(120_000);
    });
    assert.equal(hook.value.status, "SUPERSEDED");
    assert.equal(stopped, 1);
    assert.equal(chunks, 0);
    assert.equal(ws.sent.length, 0);
    assert.equal(sockets.length, 1);
  });
}

test("ordinary network loss still reconnects", async (t) => {
  const hook = await mountHook(useInterviewSocket, options);
  await act(() => t.mock.timers.tick(0));
  await act(() => sockets[0].accept());
  await act(() => sockets[0].serverClose(1006));
  await act(() => t.mock.timers.tick(1000));
  assert.equal(sockets.length, 2);
  await act(() => sockets[1].accept());
  assert.equal(hook.value.status, "CONNECTED");
});

function fakeAudio() {
  const decoded = [];
  const started = [];
  const node = () => ({ connect() {}, disconnect() {} });
  class AudioContext {
    state = "running";
    currentTime = 0;
    sampleRate = 16000;
    destination = {};
    createAnalyser() { return { ...node(), frequencyBinCount: 4, getByteFrequencyData() {} }; }
    createMediaStreamSource() { return node(); }
    createScriptProcessor() { return node(); }
    createBufferSource() { return { ...node(), start: () => started.push(true), stop() {} }; }
    decodeAudioData(bytes, resolve) { decoded.push(resolve); }
    async close() { this.state = "closed"; }
  }
  stub(window, "AudioContext", AudioContext);
  stub(globalThis, "requestAnimationFrame", () => 1);
  stub(globalThis, "cancelAnimationFrame", () => {});
  return { decoded, started };
}

test("in-flight audio decode cannot restart playback after takeover", async (t) => {
  const { decoded, started } = fakeAudio(t);
  const hook = await mountHook(useAudioPlayer);
  await act(() => hook.value.queueAudioChunk(new Uint8Array([0x49, 0x44, 0x33, 0])));
  assert.equal(decoded.length, 1);
  await act(() => hook.value.stopImmediately());
  await act(() => decoded[0]({ duration: 1 }));
  assert.equal(started.length, 0);
  assert.equal(hook.value.isPlaying, false);
});

test("late microphone permission is released after stop, even during a new start", async (t) => {
  fakeAudio(t);
  const pending = [];
  const tracks = [{ stop: t.mock.fn() }, { stop: t.mock.fn() }];
  stub(navigator, "mediaDevices", {
    getUserMedia: () => new Promise((resolve) => pending.push(resolve)),
  });
  const hook = await mountHook(useAudioRecorder);
  let firstStart, secondStart;
  await act(() => { firstStart = hook.value.startRecording(); });
  await act(() => hook.value.stopRecording());
  await act(() => { secondStart = hook.value.startRecording(); });
  await act(async () => {
    pending[0]({ getTracks: () => [tracks[0]] });
    await firstStart;
  });
  assert.equal(tracks[0].stop.mock.callCount(), 1);
  assert.equal(hook.value.isRecording, false);
  await act(async () => {
    pending[1]({ getTracks: () => [tracks[1]] });
    await secondStart;
  });
  assert.equal(hook.value.isRecording, true);
  await act(() => hook.value.stopRecording());
  assert.ok(tracks[1].stop.mock.callCount() > 0);
});
