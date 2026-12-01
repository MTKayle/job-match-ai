param(
    [ValidateSet("auto", "onnx", "pytorch")]
    [string]$Backend = "onnx"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$vieneuDir = Join-Path (Split-Path -Parent $repoRoot) "VieNeu-TTS"

if (-not (Test-Path (Join-Path $vieneuDir ".git"))) {
    throw "VieNeu-TTS is not installed at $vieneuDir. Clone it first: git clone https://github.com/pnnbao97/VieNeu-TTS.git $vieneuDir"
}

Push-Location $vieneuDir
try {
    $env:VIENEU_BACKEND = $Backend
    # ONNX int8 is materially faster than fp32 on this CPU. One stream avoids
    # CPU contention that makes the first streamed sentence stutter.
    $env:VIENEU_PRECISION = "int8"
    $env:VIENEU_MAX_STREAMS = "1"
    $env:HOST = "127.0.0.1"
    $env:PORT = "8000"
    uv run python -m apps.openai_speech
}
finally {
    Pop-Location
}
