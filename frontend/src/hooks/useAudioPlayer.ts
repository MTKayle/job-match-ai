"use client";

import { useState, useRef, useCallback, useEffect } from "react";

export interface AudioPlayerState {
  isPlaying: boolean;
  audioLevel: number; // 0.0 to 1.0 (for AI avatar speech visualizer)
  queueAudioChunk: (chunk: ArrayBuffer | Uint8Array, responseId?: string) => void;
  stopImmediately: () => void;
  cancelResponse: (responseId?: string) => void;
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
  const sourceEndTimesRef = useRef<Map<AudioBufferSourceNode, number>>(new Map());
  const cancelledResponseIdsRef = useRef<Set<string>>(new Set());
  // A PCM stream must accumulate a small lead before its first source starts.
  // Otherwise jitter between the first model chunks produces audible gaps.
  const startupPcmRef = useRef<Map<string, Uint8Array[]>>(new Map());
  const startupPcmBytesRef = useRef<Map<string, number>>(new Map());
  const startedPcmResponsesRef = useRef<Set<string>>(new Set());
  const animFrameRef = useRef<number | null>(null);
  const decodeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const playbackGenerationRef = useRef(0);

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
          const targetLevel = normalized < 0.02 ? 0 : normalized;
          setAudioLevel((prev) => (prev === 0 && targetLevel === 0 ? 0 : targetLevel));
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
    playbackGenerationRef.current += 1;
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Source might have already ended naturally
      }
    });
    activeSourcesRef.current.clear();
    sourceEndTimesRef.current.clear();
    startupPcmRef.current.clear();
    startupPcmBytesRef.current.clear();
    startedPcmResponsesRef.current.clear();

    if (audioContextRef.current) {
      nextPlayTimeRef.current = audioContextRef.current.currentTime;
    } else {
      nextPlayTimeRef.current = 0;
    }

    // Reset decode queue so pending async decodes don't schedule playback after interrupt
    decodeQueueRef.current = Promise.resolve();

    setIsPlaying(false);
    setAudioLevel(0);
  }, []);

  /**
   * Cancel a specific response (or all active responses) upon barge-in interrupt.
   * Discards stale late-arriving chunks belonging to this responseId.
   */
  const cancelResponse = useCallback(
    (responseId?: string) => {
      if (responseId) {
        cancelledResponseIdsRef.current.add(responseId);
        startupPcmRef.current.delete(responseId);
        startupPcmBytesRef.current.delete(responseId);
        startedPcmResponsesRef.current.delete(responseId);
      }
      stopImmediately();
    },
    [stopImmediately]
  );

  /**
   * Queue and seamlessly schedule an incoming audio chunk (PCM or containerized MP3/AAC).
   * Uses a serialized promise chain to ensure multi-sentence MP3 streams decode in strict FIFO order.
   */
  const queueAudioChunk = useCallback(
    (chunk: ArrayBuffer | Uint8Array, responseId?: string) => {
      const generation = playbackGenerationRef.current;
      // Stale audio protection (Milestone 5.8)
      if (responseId && cancelledResponseIdsRef.current.has(responseId)) {
        return;
      }

      try {
        const ctx = getAudioContext();
        const uint8 = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);

        if (uint8.byteLength === 0) return;

        // Detect container audio (e.g. MP3 from EdgeTTS starts with ID3, or RIFF/WAV, or OggS).
        // Avoid loose 2-byte 0xFF 0xEx checks that falsely match raw 16-bit negative PCM samples.
        const isContainerAudio =
          (uint8.byteLength >= 3 && uint8[0] === 0x49 && uint8[1] === 0x44 && uint8[2] === 0x33) || // 'ID3'
          (uint8.byteLength >= 4 && uint8[0] === 0x52 && uint8[1] === 0x49 && uint8[2] === 0x46 && uint8[3] === 0x46) || // 'RIFF'
          (uint8.byteLength >= 4 && uint8[0] === 0x4f && uint8[1] === 0x67 && uint8[2] === 0x67 && uint8[3] === 0x53); // 'OggS'

        const scheduleSource = (audioBuffer: AudioBuffer) => {
          if (generation !== playbackGenerationRef.current) return;
          if (responseId && cancelledResponseIdsRef.current.has(responseId)) {
            return;
          }

          const now = ctx.currentTime;

          // Self-pruning leak prevention: Disconnect and purge any sources that have completed
          sourceEndTimesRef.current.forEach((endTime, s) => {
            if (now > endTime + 0.1) {
              try {
                s.disconnect();
              } catch {}
              activeSourcesRef.current.delete(s);
              sourceEndTimesRef.current.delete(s);
            }
          });

          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;

          if (analyserNodeRef.current) {
            source.connect(analyserNodeRef.current);
          } else {
            source.connect(ctx.destination);
          }

          if (nextPlayTimeRef.current > 0 && nextPlayTimeRef.current < now) {
            console.warn(
              `[Audio] PCM underrun: stream was late by ${((now - nextPlayTimeRef.current) * 1000).toFixed(0)} ms`
            );
          }
          const scheduledTime = Math.max(now + 0.02, nextPlayTimeRef.current);
          source.start(scheduledTime);

          const endTime = scheduledTime + audioBuffer.duration;
          nextPlayTimeRef.current = endTime;
          activeSourcesRef.current.add(source);
          sourceEndTimesRef.current.set(source, endTime);
          setIsPlaying(true);

          source.onended = () => {
            try {
              source.disconnect();
            } catch {}
            activeSourcesRef.current.delete(source);
            sourceEndTimesRef.current.delete(source);
            if (activeSourcesRef.current.size === 0) {
              setIsPlaying(false);
            }
          };
        };

        if (isContainerAudio) {
          // Decode async container audio (MP3) in a serialized FIFO queue
          const arrayBuf = uint8.buffer.slice(
            uint8.byteOffset,
            uint8.byteOffset + uint8.byteLength
          ) as ArrayBuffer;

          decodeQueueRef.current = decodeQueueRef.current.then(async () => {
            if (generation !== playbackGenerationRef.current) return;
            if (responseId && cancelledResponseIdsRef.current.has(responseId)) {
              return;
            }
            if (ctx.state === "suspended") {
              await ctx.resume().catch(() => {});
            }

            return new Promise<void>((resolve) => {
              ctx.decodeAudioData(
                arrayBuf,
                (decoded) => {
                  scheduleSource(decoded);
                  resolve();
                },
                (err) => {
                  console.warn("Failed to decode container audio chunk:", err);
                  resolve();
                }
              );
            });
          });
        } else {
          const schedulePcm = (pcm: Uint8Array) => {
            const int16Array = new Int16Array(
              pcm.buffer,
              pcm.byteOffset,
              Math.floor(pcm.byteLength / 2)
            );
            if (int16Array.length === 0) return;

            const audioBuffer = ctx.createBuffer(1, int16Array.length, targetSampleRate);
            const channelData = audioBuffer.getChannelData(0);
            for (let i = 0; i < int16Array.length; i++) {
              channelData[i] = int16Array[i] / 32768.0;
            }
            scheduleSource(audioBuffer);
          };

          const responseKey = responseId || "__unscoped_pcm__";
          // 480 ms at 24 kHz, mono, signed 16-bit. The leading buffer is short
          // enough to feel responsive while preventing first-sentence underruns.
          const startupBytes = Math.floor(targetSampleRate * 2 * 0.48);
          if (!startedPcmResponsesRef.current.has(responseKey)) {
            const pending = startupPcmRef.current.get(responseKey) || [];
            const stableCopy = new Uint8Array(uint8);
            pending.push(stableCopy);
            const bufferedBytes = (startupPcmBytesRef.current.get(responseKey) || 0) + stableCopy.byteLength;
            startupPcmRef.current.set(responseKey, pending);
            startupPcmBytesRef.current.set(responseKey, bufferedBytes);
            if (bufferedBytes < startupBytes) return;

            startedPcmResponsesRef.current.add(responseKey);
            startupPcmRef.current.delete(responseKey);
            startupPcmBytesRef.current.delete(responseKey);
            pending.forEach(schedulePcm);
          } else {
            schedulePcm(uint8);
          }
        }
      } catch (err) {
        console.error("Error playing audio chunk:", err);
      }
    },
    [getAudioContext, targetSampleRate]
  );

  const reset = useCallback(() => {
    stopImmediately();
    cancelledResponseIdsRef.current.clear();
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
    cancelResponse,
    reset,
  };
}
