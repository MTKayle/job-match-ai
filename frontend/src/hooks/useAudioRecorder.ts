"use client";

import { useState, useRef, useCallback, useEffect } from "react";

export interface AudioRecorderOptions {
  onAudioChunk?: (chunk: ArrayBuffer) => void;
  onPcmChunk?: (pcmData: Int16Array) => void;
  targetSampleRate?: number;
}

export interface AudioRecorderState {
  isRecording: boolean;
  isMuted: boolean;
  audioLevel: number; // 0.0 to 1.0
  error: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  toggleMute: () => void;
}

/**
 * Hook for capturing microphone audio and streaming 16kHz 16-bit Mono PCM chunks.
 * Built with strict hardware resource management to prevent microphone track leakage
 * upon navigation, re-renders, or early exit.
 */
export function useAudioRecorder(options: AudioRecorderOptions = {}): AudioRecorderState {
  const { onAudioChunk, onPcmChunk, targetSampleRate = 16000 } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const activeStreamsRef = useRef<Set<MediaStream>>(new Set());
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const isMutedRef = useRef(false);
  const isStartingRef = useRef(false);
  const recordingGenerationRef = useRef(0);
  const isMountedRef = useRef(true);

  // Keep onAudioChunk and onPcmChunk refs fresh without forcing startRecording recreation
  const onAudioChunkRef = useRef(onAudioChunk);
  const onPcmChunkRef = useRef(onPcmChunk);
  useEffect(() => {
    onAudioChunkRef.current = onAudioChunk;
    onPcmChunkRef.current = onPcmChunk;
  }, [onAudioChunk, onPcmChunk]);

  // Downsample Float32Array from native rate to targetSampleRate (16kHz)
  const downsampleTo16k = useCallback(
    (input: Float32Array, inputSampleRate: number): Int16Array => {
      if (inputSampleRate === targetSampleRate) {
        const output = new Int16Array(input.length);
        for (let i = 0; i < input.length; i++) {
          const s = Math.max(-1, Math.min(1, input[i]));
          output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        return output;
      }

      const ratio = inputSampleRate / targetSampleRate;
      const newLength = Math.round(input.length / ratio);
      const result = new Int16Array(newLength);

      let offsetResult = 0;
      let offsetInput = 0;

      while (offsetResult < result.length) {
        const nextOffsetInput = Math.round((offsetResult + 1) * ratio);
        let accum = 0;
        let count = 0;
        for (let i = offsetInput; i < nextOffsetInput && i < input.length; i++) {
          accum += input[i];
          count++;
        }
        const avg = count > 0 ? accum / count : 0;
        const s = Math.max(-1, Math.min(1, avg));
        result[offsetResult] = s < 0 ? s * 0x8000 : s * 0x7fff;
        offsetResult++;
        offsetInput = nextOffsetInput;
      }

      return result;
    },
    [targetSampleRate]
  );

  const stopRecording = useCallback(() => {
    recordingGenerationRef.current += 1;
    isStartingRef.current = false;

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (processorNodeRef.current) {
      try {
        processorNodeRef.current.onaudioprocess = null;
        processorNodeRef.current.disconnect();
      } catch {}
      processorNodeRef.current = null;
    }

    if (analyserNodeRef.current) {
      try {
        analyserNodeRef.current.disconnect();
      } catch {}
      analyserNodeRef.current = null;
    }

    // Explicitly stop all tracks on the current stream
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      mediaStreamRef.current = null;
    }

    // Force stop all historical/tracked streams to prevent any browser indicator leaks
    activeStreamsRef.current.forEach((stream) => {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
    });
    activeStreamsRef.current.clear();

    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    setIsRecording(false);
    setAudioLevel(0);
  }, []);

  const startRecording = useCallback(async () => {
    if (isStartingRef.current) return;
    stopRecording();
    isStartingRef.current = true;
    const generation = recordingGenerationRef.current;
    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // If component unmounted or stopRecording was triggered during getUserMedia
      if (!isMountedRef.current || generation !== recordingGenerationRef.current) {
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
        return;
      }

      mediaStreamRef.current = stream;
      activeStreamsRef.current.add(stream);

      // AudioContext creation with cross-browser fallback
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx({ sampleRate: targetSampleRate });
      audioContextRef.current = audioCtx;

      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }

      if (!isMountedRef.current || generation !== recordingGenerationRef.current) {
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
        activeStreamsRef.current.delete(stream);
        audioCtx.close().catch(() => {});
        return;
      }

      const sourceNode = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserNodeRef.current = analyser;

      // ScriptProcessorNode for raw PCM chunks
      const processor = audioCtx.createScriptProcessor(2048, 1, 1);
      processorNodeRef.current = processor;

      processor.onaudioprocess = (event) => {
        if (isMutedRef.current) return;
        const inputData = event.inputBuffer.getChannelData(0);
        const pcm16 = downsampleTo16k(inputData, audioCtx.sampleRate);
        if (onPcmChunkRef.current && pcm16.length > 0) {
          onPcmChunkRef.current(pcm16);
        }
        if (onAudioChunkRef.current && pcm16.buffer.byteLength > 0) {
          onAudioChunkRef.current(pcm16.buffer as ArrayBuffer);
        }
      };

      sourceNode.connect(analyser);
      analyser.connect(processor);
      processor.connect(audioCtx.destination);

      // Volume level analysis loop for UI waveform visualizer (throttled to ~15 FPS to prevent React render churn & memory leaks)
      let lastLevelUpdate = 0;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = (timestamp: number) => {
        if (!analyserNodeRef.current || !isMountedRef.current) return;
        analyserNodeRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1.0, (avg / 128.0) * 1.5);

        if (timestamp - lastLevelUpdate >= 66) {
          lastLevelUpdate = timestamp;
          const targetLevel = isMutedRef.current || normalized < 0.02 ? 0 : normalized;
          setAudioLevel((prev) => (prev === 0 && targetLevel === 0 ? 0 : targetLevel));
        }

        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      animFrameRef.current = requestAnimationFrame(updateLevel);

      setIsRecording(true);
    } catch (err: unknown) {
      if (generation !== recordingGenerationRef.current) return;
      const msg = err instanceof Error ? err.message : "Không thể truy cập microphone.";
      setError(msg);
      console.error("Audio recording error:", err);
      stopRecording();
    } finally {
      if (generation === recordingGenerationRef.current) isStartingRef.current = false;
    }
  }, [downsampleTo16k, stopRecording, targetSampleRate]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = !next;
        });
      }
      if (next) {
        setAudioLevel(0);
      }
      return next;
    });
  }, []);

  // Cleanup on unmount & browser lifecycle events
  useEffect(() => {
    isMountedRef.current = true;

    const handleWindowUnload = () => {
      stopRecording();
    };

    window.addEventListener("beforeunload", handleWindowUnload);
    window.addEventListener("pagehide", handleWindowUnload);

    return () => {
      isMountedRef.current = false;
      window.removeEventListener("beforeunload", handleWindowUnload);
      window.removeEventListener("pagehide", handleWindowUnload);
      stopRecording();
    };
  }, [stopRecording]);

  return {
    isRecording,
    isMuted,
    audioLevel,
    error,
    startRecording,
    stopRecording,
    toggleMute,
  };
}
