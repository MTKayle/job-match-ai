"use client";

import { useState, useRef, useCallback, useEffect } from "react";

export interface AudioPlayerState {
  isPlaying: boolean;
  audioLevel: number; // 0.0 to 1.0 (for AI avatar speech visualizer)
  queueAudioChunk: (chunk: ArrayBuffer | Uint8Array) => void;
  stopImmediately: () => void;
  reset: () => void;
}

/**
 * Hook for smooth streaming playback of 24kHz 16-bit Mono PCM audio chunks
 * with instant interruption handling on Gemini VAD trigger.
 */
export function useAudioPlayer(targetSampleRate = 24000): AudioPlayerState {
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const animFrameRef = useRef<number | null>(null);

  // Initialize or get the running AudioContext
  const getAudioContext = useCallback((): AudioContext => {
    if (!audioContextRef.current || audioContextRef.current.state === "closed") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: targetSampleRate });
      audioContextRef.current = ctx;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.connect(ctx.destination);
      analyserNodeRef.current = analyser;

      // Amplitude measurement loop (throttled to ~15 FPS to prevent React render churn & memory leaks)
      let lastLevelUpdate = 0;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = (timestamp: number) => {
        if (!analyserNodeRef.current || !audioContextRef.current) return;
        analyserNodeRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1.0, (avg / 128.0) * 1.6);

        if (timestamp - lastLevelUpdate >= 66) {
          lastLevelUpdate = timestamp;
          setAudioLevel(normalized);
        }

        // Check if anything is still active
        if (activeSourcesRef.current.size === 0 && normalized < 0.01) {
          setIsPlaying(false);
        }

        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      animFrameRef.current = requestAnimationFrame(updateLevel);
    }

    if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume().catch(() => {});
    }

    return audioContextRef.current;
  }, [targetSampleRate]);

  /**
   * Immediately stops all playing and scheduled audio buffers.
   * Crucial for conversational responsiveness when user interrupts the AI.
   */
  const stopImmediately = useCallback(() => {
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Source might have already ended naturally
      }
    });
    activeSourcesRef.current.clear();

    if (audioContextRef.current) {
      nextPlayTimeRef.current = audioContextRef.current.currentTime;
    } else {
      nextPlayTimeRef.current = 0;
    }

    setIsPlaying(false);
    setAudioLevel(0);
  }, []);

  /**
   * Queue and seamlessly schedule an incoming 16-bit 24kHz PCM chunk.
   */
  const queueAudioChunk = useCallback(
    (chunk: ArrayBuffer | Uint8Array) => {
      try {
        const ctx = getAudioContext();
        const buffer = chunk instanceof ArrayBuffer ? chunk : chunk.buffer;
        const int16Array = new Int16Array(
          buffer,
          chunk instanceof Uint8Array ? chunk.byteOffset : 0,
          Math.floor((chunk instanceof Uint8Array ? chunk.byteLength : buffer.byteLength) / 2)
        );

        if (int16Array.length === 0) return;

        // Convert Int16 [-32768, 32767] -> Float32 [-1.0, 1.0]
        const audioBuffer = ctx.createBuffer(1, int16Array.length, targetSampleRate);
        const channelData = audioBuffer.getChannelData(0);

        for (let i = 0; i < int16Array.length; i++) {
          channelData[i] = int16Array[i] / 32768.0;
        }

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;

        if (analyserNodeRef.current) {
          source.connect(analyserNodeRef.current);
        } else {
          source.connect(ctx.destination);
        }

        // Schedule playback sequentially without gaps or overlaps
        const now = ctx.currentTime;
        const scheduledTime = Math.max(now + 0.02, nextPlayTimeRef.current);
        source.start(scheduledTime);

        nextPlayTimeRef.current = scheduledTime + audioBuffer.duration;
        activeSourcesRef.current.add(source);
        setIsPlaying(true);

        source.onended = () => {
          try {
            source.stop();
            source.disconnect();
          } catch {}
          activeSourcesRef.current.delete(source);
          if (activeSourcesRef.current.size === 0) {
            setIsPlaying(false);
          }
        };
      } catch (err) {
        console.error("Error playing audio chunk:", err);
      }
    },
    [getAudioContext, targetSampleRate]
  );

  const reset = useCallback(() => {
    stopImmediately();
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, [stopImmediately]);

  useEffect(() => {
    return () => {
      reset();
    };
  }, [reset]);

  return {
    isPlaying,
    audioLevel,
    queueAudioChunk,
    stopImmediately,
    reset,
  };
}
