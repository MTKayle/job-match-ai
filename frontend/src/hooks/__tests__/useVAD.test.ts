import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { VADConfig, VADCallbacks } from "../useVAD";

const { VADEngine } = (await import(new URL("../useVAD.ts", import.meta.url).href)) as {
  VADEngine: typeof import("../useVAD").VADEngine;
};

// --- Test Helpers ---
// At 16kHz, 320 samples = exactly 20ms of audio
const SAMPLE_RATE = 16000;
const FRAME_SAMPLES = 320; // 20ms

function createSineFrame(sampleCount = FRAME_SAMPLES, frequency = 250, amplitude = 12000): Int16Array {
  const frame = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    frame[i] = Math.round(amplitude * Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE));
  }
  return frame;
}

function createSilenceFrame(sampleCount = FRAME_SAMPLES): Int16Array {
  return new Int16Array(sampleCount); // Zeros, RMS = 0.0
}

function createHighZcrFrame(sampleCount = FRAME_SAMPLES, amplitude = 1500): Int16Array {
  const frame = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    frame[i] = i % 2 === 0 ? amplitude : -amplitude;
  }
  return frame;
}

describe("useVAD / VADEngine Test Suite", () => {
  it("1. Normal speech start and end state transitions", () => {
    let speechStartedCount = 0;
    let speechEndedCount = 0;
    let speechEndReason = "";

    const callbacks: VADCallbacks = {
      onSpeechStarted: () => {
        speechStartedCount++;
      },
      onSpeechEnded: (reason) => {
        speechEndedCount++;
        speechEndReason = reason || "";
      },
    };

    const config: VADConfig = {
      silenceDurationMs: 800,
      minSpeechDurationMs: 150,
      preSpeechBufferMs: 250,
      maxTurnDurationMs: 120000,
      energyThreshold: 0.03,
      sampleRate: SAMPLE_RATE,
    };

    const vad = new VADEngine(callbacks, config);
    assert.strictEqual(vad.isSpeaking, false, "Initial state should be silent");

    // Feed 5 frames of silence (100ms)
    for (let i = 0; i < 5; i++) {
      vad.processChunk(createSilenceFrame());
    }
    assert.strictEqual(vad.isSpeaking, false, "Should remain silent during background frames");
    assert.strictEqual(speechStartedCount, 0, "onSpeechStarted should not have fired");

    // Feed 10 frames of speech (200ms > 150ms minSpeechDuration)
    for (let i = 0; i < 10; i++) {
      vad.processChunk(createSineFrame());
    }
    assert.strictEqual(vad.isSpeaking, true, "Should transition to speaking after sustained speech");
    assert.strictEqual(speechStartedCount, 1, "onSpeechStarted should fire exactly once");

    // Feed 45 frames of silence (900ms > 800ms silence tolerance)
    for (let i = 0; i < 45; i++) {
      vad.processChunk(createSilenceFrame());
    }
    assert.strictEqual(vad.isSpeaking, false, "Should transition to silent after 800ms pause");
    assert.strictEqual(speechEndedCount, 1, "onSpeechEnded should fire exactly once");
    assert.strictEqual(speechEndReason, "SILENCE", "Speech ended reason should be SILENCE");
  });

  it("2. Pre-speech circular ring buffer (250ms) retains and flushes audio", () => {
    const emittedChunks: ArrayBuffer[] = [];
    let speechStartedFired = false;

    const callbacks: VADCallbacks = {
      onSpeechStarted: () => {
        speechStartedFired = true;
      },
      onSpeechChunk: (chunk) => {
        emittedChunks.push(chunk);
      },
    };

    const config: VADConfig = {
      silenceDurationMs: 800,
      minSpeechDurationMs: 150,
      preSpeechBufferMs: 250, // Holds ~12-13 frames (250ms / 20ms)
      sampleRate: SAMPLE_RATE,
    };

    const vad = new VADEngine(callbacks, config);

    // Feed 20 frames of silence (400ms > 250ms buffer limit)
    for (let i = 0; i < 20; i++) {
      vad.processChunk(createSilenceFrame());
    }
    assert.strictEqual(emittedChunks.length, 0, "No chunks should be emitted during pure silence");

    // Feed 8 frames of speech (160ms > 150ms threshold)
    for (let i = 0; i < 8; i++) {
      vad.processChunk(createSineFrame());
    }
    assert.strictEqual(speechStartedFired, true, "Speech onset should be confirmed");

    // Verify ring buffer flush:
    // Should contain evicted rolling pre-speech silence frames + 8 onset speech frames
    // 250ms / 20ms = ~12 frames of pre-speech + 8 speech frames = ~20 chunks flushed
    assert.ok(emittedChunks.length >= 18, `Should flush pre-speech buffer; got ${emittedChunks.length} chunks`);
  });

  it("3. Rejection of short acoustic transients (< 150ms)", () => {
    let speechStartedFired = false;
    let speechEndedFired = false;

    const callbacks: VADCallbacks = {
      onSpeechStarted: () => {
        speechStartedFired = true;
      },
      onSpeechEnded: () => {
        speechEndedFired = true;
      },
    };

    const vad = new VADEngine(callbacks, {
      minSpeechDurationMs: 150,
      sampleRate: SAMPLE_RATE,
    });

    // 5 frames of silence (100ms)
    for (let i = 0; i < 5; i++) vad.processChunk(createSilenceFrame());

    // 4 frames of loud speech-level transient (80ms - cough or mic bump < 150ms)
    for (let i = 0; i < 4; i++) vad.processChunk(createSineFrame());

    // Immediately follow with 10 frames of silence (200ms)
    for (let i = 0; i < 10; i++) vad.processChunk(createSilenceFrame());

    assert.strictEqual(speechStartedFired, false, "Transient < 150ms must NOT trigger onSpeechStarted");
    assert.strictEqual(speechEndedFired, false, "Transient must NOT trigger onSpeechEnded");
    assert.strictEqual(vad.isSpeaking, false, "VAD state must remain silent");
  });

  it("4. Silence tolerance: preserves continuous turn during pauses < 800ms", () => {
    let speechEndedFired = false;

    const callbacks: VADCallbacks = {
      onSpeechEnded: () => {
        speechEndedFired = true;
      },
    };

    const vad = new VADEngine(callbacks, {
      silenceDurationMs: 800,
      minSpeechDurationMs: 150,
      sampleRate: SAMPLE_RATE,
    });

    // Start speech (160ms)
    for (let i = 0; i < 8; i++) vad.processChunk(createSineFrame());
    assert.strictEqual(vad.isSpeaking, true, "Speech should be active");

    // Pause for 500ms (25 frames of silence, < 800ms tolerance)
    for (let i = 0; i < 25; i++) vad.processChunk(createSilenceFrame());
    assert.strictEqual(vad.isSpeaking, true, "Speech must NOT end during natural 500ms pause");
    assert.strictEqual(speechEndedFired, false, "onSpeechEnded must not fire during short pause");

    // Resume speech (100ms)
    for (let i = 0; i < 5; i++) vad.processChunk(createSineFrame());
    assert.strictEqual(vad.isSpeaking, true, "Speech remains active after resumption");

    // Now pause for 900ms (> 800ms tolerance)
    for (let i = 0; i < 45; i++) vad.processChunk(createSilenceFrame());
    assert.strictEqual(vad.isSpeaking, false, "Speech must end after 800ms silence tolerance");
    assert.strictEqual(speechEndedFired, true, "onSpeechEnded must fire once silence expires");
  });

  it("5. Max duration safety cutoff auto-finalizes turn", () => {
    let speechEndedReason = "";

    const callbacks: VADCallbacks = {
      onSpeechEnded: (reason) => {
        speechEndedReason = reason || "";
      },
    };

    // Configure small max duration for unit test execution speed (1000ms)
    const vad = new VADEngine(callbacks, {
      maxTurnDurationMs: 1000,
      minSpeechDurationMs: 100,
      silenceDurationMs: 2000,
      sampleRate: SAMPLE_RATE,
    });

    // Feed continuous speech until max duration is reached (5 frames onset + 50 frames turn = 55 frames * 20ms = 1100ms)
    for (let i = 0; i < 55; i++) {
      vad.processChunk(createSineFrame());
    }

    assert.strictEqual(vad.isSpeaking, false, "Speech must auto-finalize after reaching max duration");
    assert.strictEqual(speechEndedReason, "MAX_DURATION", "Reason should be MAX_DURATION");
  });

  it("6. Manual forceSpeechEnd overrides turn immediately", () => {
    let speechEndedReason = "";

    const callbacks: VADCallbacks = {
      onSpeechEnded: (reason) => {
        speechEndedReason = reason || "";
      },
    };

    const vad = new VADEngine(callbacks, {
      minSpeechDurationMs: 150,
      sampleRate: SAMPLE_RATE,
    });

    // Start speech
    for (let i = 0; i < 8; i++) vad.processChunk(createSineFrame());
    assert.strictEqual(vad.isSpeaking, true, "Speech should be active");

    // Candidate clicks "Tôi đã nói xong"
    vad.forceSpeechEnd();
    assert.strictEqual(vad.isSpeaking, false, "Should immediately set isSpeaking to false");
    assert.strictEqual(speechEndedReason, "MANUAL", "Speech ended reason should be MANUAL");
  });

  it("7. Hardware & node cleanup via reset clears all buffers and accumulators", () => {
    const vad = new VADEngine({}, {
      minSpeechDurationMs: 150,
      preSpeechBufferMs: 250,
      sampleRate: SAMPLE_RATE,
    });

    // Feed speech to build up internal state
    for (let i = 0; i < 8; i++) vad.processChunk(createSineFrame());
    assert.strictEqual(vad.isSpeaking, true);

    // Call reset
    vad.reset();
    assert.strictEqual(vad.isSpeaking, false, "State should be reset");
    assert.strictEqual(vad.ringBufferSize, 0, "Ring buffer should be empty");
    assert.strictEqual(vad.silenceDurationMs, 0, "Silence accumulator should be 0");
    assert.strictEqual(vad.turnDurationMs, 0, "Turn duration accumulator should be 0");
  });

  it("8. Zero-Crossing Rate (ZCR) heuristic detects unvoiced fricatives", () => {
    let speechStartedFired = false;

    const callbacks: VADCallbacks = {
      onSpeechStarted: () => {
        speechStartedFired = true;
      },
    };

    const vad = new VADEngine(callbacks, {
      minSpeechDurationMs: 150,
      energyThreshold: 0.05,     // High RMS threshold
      minEnergyForZcr: 0.015,    // Low RMS threshold for fricatives
      zcrThreshold: 0.20,        // High ZCR threshold
      sampleRate: SAMPLE_RATE,
    });

    // Feed high-frequency alternating frames (high ZCR, moderate energy)
    for (let i = 0; i < 10; i++) {
      vad.processChunk(createHighZcrFrame(FRAME_SAMPLES, 1200));
    }

    assert.strictEqual(speechStartedFired, true, "Unvoiced fricative with high ZCR should trigger speech onset");
  });
});
