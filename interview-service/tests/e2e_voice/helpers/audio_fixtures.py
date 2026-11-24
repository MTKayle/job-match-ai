"""Synthetic PCM audio generators for E2E voice testing.

Generates standard 16-bit signed little-endian mono PCM audio chunks
at configurable sample rates (default 16kHz for client, 24kHz for server/TTS).
"""

from __future__ import annotations

import math
import struct


def generate_pcm_sine(
    duration_ms: int = 1000,
    freq: int = 440,
    sample_rate: int = 16000,
    amplitude: float = 0.5,
) -> bytes:
    """Generate 16-bit signed little-endian mono PCM sine wave."""
    total_samples = int(sample_rate * (duration_ms / 1000.0))
    max_amp = 32767.0 * max(0.0, min(1.0, amplitude))
    samples = []
    angular_step = 2.0 * math.pi * freq / sample_rate

    for i in range(total_samples):
        sample_val = int(max_amp * math.sin(i * angular_step))
        sample_val = max(-32768, min(32767, sample_val))
        samples.append(sample_val)

    return struct.pack(f"<{len(samples)}h", *samples)


def generate_pcm_silence(
    duration_ms: int = 1000,
    sample_rate: int = 16000,
) -> bytes:
    """Generate 16-bit mono silence (all zeros) of specified duration."""
    total_samples = int(sample_rate * (duration_ms / 1000.0))
    return b"\x00" * (total_samples * 2)


def generate_speech_simulation(
    duration_ms: int = 2000,
    sample_rate: int = 16000,
) -> bytes:
    """Generate multi-harmonic audio simulating human speech formant energy.

    Combines fundamental pitch (140Hz) and vocal formants (700Hz, 2200Hz)
    modulated by a syllabic rhythm (4Hz) to produce authentic VAD energy profiles.
    """
    total_samples = int(sample_rate * (duration_ms / 1000.0))
    samples = []

    f0 = 140.0   # Fundamental voice frequency (pitch)
    f1 = 700.0   # First formant
    f2 = 2200.0  # Second formant
    cadence = 4.0  # Syllabic envelope modulation

    for i in range(total_samples):
        t = i / sample_rate
        # Syllabic envelope
        envelope = 0.6 + 0.4 * math.sin(2.0 * math.pi * cadence * t)
        # Multi-harmonic voice synthesis
        signal = (
            0.5 * math.sin(2.0 * math.pi * f0 * t)
            + 0.3 * math.sin(2.0 * math.pi * f1 * t)
            + 0.2 * math.sin(2.0 * math.pi * f2 * t)
        )
        val = int(24000.0 * envelope * signal)
        val = max(-32768, min(32767, val))
        samples.append(val)

    return struct.pack(f"<{len(samples)}h", *samples)


def generate_paused_speech(
    speech_ms: int = 1000,
    pause_ms: int = 800,
    sample_rate: int = 16000,
) -> bytes:
    """Generate speech segment followed by silence and a second speech segment.

    Useful for validating VAD pause-tolerance thresholds (e.g. 700ms - 1000ms).
    """
    first_speech = generate_speech_simulation(duration_ms=speech_ms, sample_rate=sample_rate)
    silence = generate_pcm_silence(duration_ms=pause_ms, sample_rate=sample_rate)
    second_speech = generate_speech_simulation(duration_ms=speech_ms, sample_rate=sample_rate)
    return first_speech + silence + second_speech
