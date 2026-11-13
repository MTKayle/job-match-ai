"use client";

import { useState, useRef, useCallback, useEffect } from "react";

export interface AudioRecorderOptions {
  onAudioChunk?: (chunk: ArrayBuffer) => void;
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
 */
export function useAudioRecorder(options: AudioRecorderOptions = {}): AudioRecorderState {
  const { onAudioChunk, targetSampleRate = 16000 } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const isMutedRef = useRef(false);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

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
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (processorNodeRef.current) {
      processorNodeRef.current.disconnect();
      processorNodeRef.current = null;
    }

    if (analyserNodeRef.current) {
      analyserNodeRef.current.disconnect();
      analyserNodeRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    setIsRecording(false);
    setAudioLevel(0);
  }, []);

  const startRecording = useCallback(async () => {
    stopRecording();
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

      mediaStreamRef.current = stream;

      // AudioContext creation with cross-browser fallback
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx({ sampleRate: targetSampleRate });
      audioContextRef.current = audioCtx;

      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }

      const sourceNode = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserNodeRef.current = analyser;

      // ScriptProcessorNode for wide browser support of raw PCM chunks
      // BufferSize 2048 gives ~128ms latency chunks at 16kHz
      const processor = audioCtx.createScriptProcessor(2048, 1, 1);
      processorNodeRef.current = processor;

      processor.onaudioprocess = (event) => {
        if (isMutedRef.current) return;
        const inputData = event.inputBuffer.getChannelData(0);
        const pcm16 = downsampleTo16k(inputData, audioCtx.sampleRate);
        if (onAudioChunk && pcm16.buffer.byteLength > 0) {
          onAudioChunk(pcm16.buffer);
        }
      };

      sourceNode.connect(analyser);
      analyser.connect(processor);
      processor.connect(audioCtx.destination);

      // Volume level analysis loop for UI waveform visualizer
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        if (!analyserNodeRef.current) return;
        analyserNodeRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1.0, (avg / 128.0) * 1.5);
        setAudioLevel(isMutedRef.current ? 0 : normalized);

        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      setIsRecording(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể truy cập microphone.";
      setError(msg);
      console.error("Audio recording error:", err);
      stopRecording();
    }
  }, [downsampleTo16k, onAudioChunk, stopRecording, targetSampleRate]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = !next;
        });
      }
      return next;
    });
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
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
