"use client";

import { useRef, useCallback, useState, useEffect } from "react";

export interface VADConfig {
  /** Silence duration before declaring speech end (700-1000ms). Default: 800ms */
  silenceDurationMs?: number;
  /** Transient filter: minimum continuous speech duration to confirm speech onset. Default: 150ms */
  minSpeechDurationMs?: number;
  /** Duration of audio buffered before speech onset (200-300ms). Default: 250ms */
  preSpeechBufferMs?: number;
  /** Max continuous turn duration cutoff to prevent runaway sessions. Default: 120000ms (120s) */
  maxTurnDurationMs?: number;
  /** RMS energy threshold for speech detection. Default: 0.030 */
  energyThreshold?: number;
  /** Zero-crossing rate threshold for unvoiced speech detection. Default: 0.120 */
  zcrThreshold?: number;
  /** Minimum RMS energy to qualify for ZCR-assisted speech detection. Default: 0.018 */
  minEnergyForZcr?: number;
  /** Target sample rate in Hz. Default: 16000 */
  sampleRate?: number;
}

export interface VADCallbacks {
  /** Triggered once when speech onset is confirmed (>minSpeechDurationMs), providing onset RMS energy */
  onSpeechStarted?: (rms?: number) => void;
  /** Triggered when silence duration exceeds silenceDurationMs, turn reaches maxTurnDurationMs, or manually ended */
  onSpeechEnded?: (reason?: "SILENCE" | "MAX_DURATION" | "MANUAL") => void;
  /** Audio chunks emitted during speech (includes flushed pre-speech buffer) */
  onSpeechChunk?: (chunk: ArrayBuffer) => void;
}

export interface VADState {
  isSpeaking: boolean;
  rms: number;
  zcr: number;
  speechDurationMs: number;
  silenceDurationMs: number;
}

export interface UseVADReturn {
  isSpeaking: boolean;
  state: VADState;
  processAudioChunk: (pcmData: Int16Array) => void;
  resetVAD: () => void;
  forceSpeechEnd: () => void;
}

export interface RingBufferItem {
  buffer: ArrayBuffer;
  durationMs: number;
}

/**
 * Pure TypeScript Signal Processing Engine for Voice Activity Detection.
 * Free of DOM / React dependencies to enable 100% deterministic unit testing in Node.js.
 */
export class VADEngine {
  private callbacks: VADCallbacks;
  private config: Required<VADConfig>;

  private _isSpeaking: boolean = false;
  private onsetSpeechMs: number = 0;
  private silenceMs: number = 0;
  private _turnDurationMs: number = 0;
  private ringBuffer: RingBufferItem[] = [];
  private _bufferedDurationMs: number = 0;
  private lastRms: number = 0;
  private lastZcr: number = 0;

  constructor(callbacks: VADCallbacks = {}, config: VADConfig = {}) {
    this.callbacks = callbacks;
    this.config = {
      silenceDurationMs: config.silenceDurationMs ?? 800,
      minSpeechDurationMs: config.minSpeechDurationMs ?? 150,
      preSpeechBufferMs: config.preSpeechBufferMs ?? 250,
      maxTurnDurationMs: config.maxTurnDurationMs ?? 120000,
      energyThreshold: config.energyThreshold ?? 0.03,
      zcrThreshold: config.zcrThreshold ?? 0.12,
      minEnergyForZcr: config.minEnergyForZcr ?? 0.018,
      sampleRate: config.sampleRate ?? 16000,
    };
  }

  public updateCallbacks(callbacks: VADCallbacks): void {
    this.callbacks = callbacks;
  }

  public updateConfig(config: VADConfig): void {
    if (config.silenceDurationMs !== undefined) this.config.silenceDurationMs = config.silenceDurationMs;
    if (config.minSpeechDurationMs !== undefined) this.config.minSpeechDurationMs = config.minSpeechDurationMs;
    if (config.preSpeechBufferMs !== undefined) this.config.preSpeechBufferMs = config.preSpeechBufferMs;
    if (config.maxTurnDurationMs !== undefined) this.config.maxTurnDurationMs = config.maxTurnDurationMs;
    if (config.energyThreshold !== undefined) this.config.energyThreshold = config.energyThreshold;
    if (config.zcrThreshold !== undefined) this.config.zcrThreshold = config.zcrThreshold;
    if (config.minEnergyForZcr !== undefined) this.config.minEnergyForZcr = config.minEnergyForZcr;
    if (config.sampleRate !== undefined) this.config.sampleRate = config.sampleRate;
  }

  get isSpeaking(): boolean {
    return this._isSpeaking;
  }

  get ringBufferSize(): number {
    return this.ringBuffer.length;
  }

  get bufferedDurationMs(): number {
    return this._bufferedDurationMs;
  }

  get silenceDurationMs(): number {
    return this.silenceMs;
  }

  get turnDurationMs(): number {
    return this._turnDurationMs;
  }

  get state(): VADState {
    return {
      isSpeaking: this._isSpeaking,
      rms: this.lastRms,
      zcr: this.lastZcr,
      speechDurationMs: this._turnDurationMs,
      silenceDurationMs: this.silenceMs,
    };
  }

  public reset(): void {
    this._isSpeaking = false;
    this.onsetSpeechMs = 0;
    this.silenceMs = 0;
    this._turnDurationMs = 0;
    this.ringBuffer = [];
    this._bufferedDurationMs = 0;
  }

  public forceSpeechEnd(): void {
    if (this._isSpeaking) {
      this._isSpeaking = false;
      this.callbacks.onSpeechEnded?.("MANUAL");
      this.reset();
    }
  }

  public processChunk(pcmData: Int16Array): void {
    const len = pcmData.length;
    if (len === 0) return;

    const frameDurationMs = (len / this.config.sampleRate) * 1000;

    // 1. Calculate RMS Energy and Zero-Crossing Rate (ZCR)
    let sumSquares = 0;
    let zeroCrossings = 0;
    let prevSign = pcmData[0] >= 0;

    for (let i = 0; i < len; i++) {
      const norm = pcmData[i] / 32768.0;
      sumSquares += norm * norm;
      const currentSign = pcmData[i] >= 0;
      if (currentSign !== prevSign) {
        zeroCrossings++;
        prevSign = currentSign;
      }
    }

    const rms = Math.sqrt(sumSquares / len);
    const zcr = len > 1 ? zeroCrossings / (len - 1) : 0;
    this.lastRms = rms;
    this.lastZcr = zcr;

    // Dual-threshold decision heuristic: Voiced speech OR unvoiced consonant/fricative
    const isVoiced = rms >= this.config.energyThreshold;
    const isUnvoiced = rms >= this.config.minEnergyForZcr && zcr >= this.config.zcrThreshold;
    const isSpeechFrame = isVoiced || isUnvoiced;

    // Safe clone of PCM chunk buffer for storage / transport
    const chunkBuffer = pcmData.buffer.slice(
      pcmData.byteOffset,
      pcmData.byteOffset + pcmData.byteLength
    ) as ArrayBuffer;

    if (!this._isSpeaking) {
      // --- SILENCE STATE ---
      if (isSpeechFrame) {
        this.onsetSpeechMs += frameDurationMs;

        // Buffer onset frame into pre-speech ring buffer
        this.ringBuffer.push({ buffer: chunkBuffer, durationMs: frameDurationMs });
        this._bufferedDurationMs += frameDurationMs;

        // Check if speech energy has been sustained through the transient filter threshold (150ms)
        if (this.onsetSpeechMs >= this.config.minSpeechDurationMs) {
          this._isSpeaking = true;
          this.callbacks.onSpeechStarted?.(this.lastRms);

          // Flush ring buffer (contains pre-speech silence + onset frames)
          for (const item of this.ringBuffer) {
            this.callbacks.onSpeechChunk?.(item.buffer);
          }
          this.ringBuffer = [];
          this._bufferedDurationMs = 0;

          this.onsetSpeechMs = 0;
          this.silenceMs = 0;
          this._turnDurationMs = 0;
        }
      } else {
        // Frame is silence: reset onset transient counter
        this.onsetSpeechMs = 0;

        // Append to circular ring buffer
        this.ringBuffer.push({ buffer: chunkBuffer, durationMs: frameDurationMs });
        this._bufferedDurationMs += frameDurationMs;

        // Evict frames exceeding preSpeechBufferMs (FIFO)
        while (
          this._bufferedDurationMs > this.config.preSpeechBufferMs &&
          this.ringBuffer.length > 1
        ) {
          const removed = this.ringBuffer.shift();
          if (removed) {
            this._bufferedDurationMs -= removed.durationMs;
          }
        }
      }
    } else {
      // --- SPEAKING STATE ---
      this._turnDurationMs += frameDurationMs;

      // Emit active audio chunk
      this.callbacks.onSpeechChunk?.(chunkBuffer);

      // Safety cutoff check: 120s max duration
      if (this._turnDurationMs >= this.config.maxTurnDurationMs) {
        this._isSpeaking = false;
        this.callbacks.onSpeechEnded?.("MAX_DURATION");
        this.reset();
        return;
      }

      if (isSpeechFrame) {
        // Continuous speech resets silence accumulator
        this.silenceMs = 0;
      } else {
        // Accumulate silence duration
        this.silenceMs += frameDurationMs;
        if (this.silenceMs >= this.config.silenceDurationMs) {
          this._isSpeaking = false;
          this.callbacks.onSpeechEnded?.("SILENCE");
          this.reset();
          return;
        }
      }
    }
  }

  public processAudioChunk(pcmData: Int16Array): void {
    this.processChunk(pcmData);
  }
}

/**
 * React hook wrapper around VADEngine for UI components.
 */
export function useVAD(
  callbacks: VADCallbacks = {},
  config: VADConfig = {}
): UseVADReturn {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const isSpeakingRef = useRef(false);
  const vadStateRef = useRef<VADState>({
    isSpeaking: false,
    rms: 0,
    zcr: 0,
    speechDurationMs: 0,
    silenceDurationMs: 0,
  });

  const callbacksRef = useRef<VADCallbacks>(callbacks);
  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  const engineRef = useRef<VADEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new VADEngine(
      {
        onSpeechStarted: (rms) => {
          isSpeakingRef.current = true;
          setIsSpeaking(true);
          callbacksRef.current.onSpeechStarted?.(rms);
        },
        onSpeechEnded: (reason) => {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          callbacksRef.current.onSpeechEnded?.(reason);
        },
        onSpeechChunk: (chunk) => {
          callbacksRef.current.onSpeechChunk?.(chunk);
        },
      },
      config
    );
  }

  // Keep engine config synchronized
  useEffect(() => {
    engineRef.current?.updateConfig(config);
  }, [
    config.silenceDurationMs,
    config.minSpeechDurationMs,
    config.preSpeechBufferMs,
    config.maxTurnDurationMs,
    config.energyThreshold,
    config.zcrThreshold,
    config.minEnergyForZcr,
    config.sampleRate,
  ]);

  const resetVAD = useCallback(() => {
    engineRef.current?.reset();
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    vadStateRef.current = {
      isSpeaking: false,
      rms: 0,
      zcr: 0,
      speechDurationMs: 0,
      silenceDurationMs: 0,
    };
  }, []);

  const forceSpeechEnd = useCallback(() => {
    engineRef.current?.forceSpeechEnd();
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    vadStateRef.current = {
      isSpeaking: false,
      rms: 0,
      zcr: 0,
      speechDurationMs: 0,
      silenceDurationMs: 0,
    };
  }, []);

  // Highly optimized processAudioChunk: does NOT cause state churn 24 times/second
  const processAudioChunk = useCallback((pcmData: Int16Array) => {
    if (!engineRef.current) return;
    engineRef.current.processChunk(pcmData);
    const st = engineRef.current.state;
    vadStateRef.current = st;

    // Only trigger React state update if speaking status actually flipped
    if (st.isSpeaking !== isSpeakingRef.current) {
      isSpeakingRef.current = st.isSpeaking;
      setIsSpeaking(st.isSpeaking);
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      engineRef.current?.reset();
    };
  }, []);

  return {
    isSpeaking,
    state: vadStateRef.current,
    processAudioChunk,
    resetVAD,
    forceSpeechEnd,
  };
}
