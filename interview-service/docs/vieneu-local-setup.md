# VieNeu-TTS local service

The interview service sends Vietnamese speech requests to VieNeu at
`http://127.0.0.1:8000/v1/audio/speech`. It requests 24 kHz PCM, so no frontend
audio change is required.

1. Clone the official open-source VieNeu v3 Turbo repository beside this project:

```powershell
git clone https://github.com/pnnbao97/VieNeu-TTS.git D:\ITProject\JobMatchAI\VieNeu-TTS
```

2. Prepare the local CPU runtime (one time):

```powershell
Set-Location D:\ITProject\JobMatchAI\VieNeu-TTS
uv sync
```

3. Start VieNeu in a separate terminal:

```powershell
Set-Location D:\ITProject\JobMatchAI\interview-service
.\scripts\start-vieneu-tts.ps1 -Backend onnx
```

4. Start the interview service normally. New pipeline sessions use `vieneu`.
Persisted sessions that previously selected `edge-tts` are migrated to VieNeu
when they resume.

For the GTX 1650 (4 GB) on this machine, use the ONNX/CPU server first. The
startup script selects the optimized `int8` model and one local stream. On
this machine this avoids CPU contention while the browser buffers the next
sentence during playback. The
repository's CUDA deployment requires more VRAM for the recommended v3 Turbo
path. The first synthesis downloads model assets, so let it complete before
starting an interview.
