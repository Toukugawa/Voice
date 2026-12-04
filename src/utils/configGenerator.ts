import type { HardwareAndPipelineConfig } from '../types/kestrel.ts';
import { calculateG513qyTelemetry } from './hardwareOptimizer.ts';

export type ExportableFileName =
  | 'discord_voice_listener.py'
  | 'whisper_local_config.yaml'
  | 'g513qy_tuning.json'
  | 'applio_local_config.json'
  | 'run_g513qy.bat';

export const ALLOWED_EXPORT_FILES: ExportableFileName[] = [
  'discord_voice_listener.py',
  'whisper_local_config.yaml',
  'g513qy_tuning.json',
  'applio_local_config.json',
  'run_g513qy.bat',
];

export function sanitizeLoopbackHost(host: string): string {
  const cleaned = host.trim().toLowerCase();
  if (cleaned === 'localhost' || cleaned === '127.0.0.1') {
    return cleaned;
  }
  return '127.0.0.1';
}

export function generateWhisperLocalYaml(config: HardwareAndPipelineConfig): string {
  const host = sanitizeLoopbackHost(config.whisperLocalHost);
  const computeType = config.whisperPrecision === 'fp16' ? 'float16' : 'int8_float16';
  const device = config.runtimeBackend === 'linux-rocm' ? 'cuda' : 'auto';

  return `# Kestrel Voice — drajb/whisper-local Configuration
# Repository: https://github.com/drajb/whisper-local
# Hardware: ASUS ROG Strix G15 Advantage Edition (G513QY: Ryzen 9 5900HX + RX 6800M 12GB)
# Start OpenAI-compatible server: whisper-local --serve --serve-port ${config.whisperLocalPort}

whisper:
  model: ${config.whisperModel}
  device: ${device}
  compute_type: ${computeType}
  beam_size: ${config.beamSize}
  vad_filter: true
  task: translate
  language: auto

server:
  enabled: true
  host: ${host}
  port: ${config.whisperLocalPort}
  openai_compatible_endpoint: http://${host}:${config.whisperLocalPort}/v1/audio/transcriptions
  telemetry: false

g513qy_tuning:
  runtime_backend: ${config.runtimeBackend}
  rocm_gfx_override: ${config.runtimeBackend === 'linux-rocm' ? '"10.3.0"' : 'null'}
  chunk_window_sec: ${config.chunkWindowSec.toFixed(1)}
  prioritize_gpu_utilization: ${config.prioritizeGpuUtilization ? 'true' : 'false'}
  ai_vram_cap_gb: ${config.vramCapGb.toFixed(1)}
`;
}

export function generateG513qyTuningJson(config: HardwareAndPipelineConfig): string {
  const telemetry = calculateG513qyTelemetry(config);
  const whisperHost = sanitizeLoopbackHost(config.whisperLocalHost);
  const payload = {
    hardware_target: {
      laptop_model: 'ASUS ROG Strix G15 Advantage Edition (G513QY)',
      cpu: 'AMD Ryzen 9 5900HX (8C/16T Zen 3)',
      gpu: 'AMD Radeon RX 6800M 12GB GDDR6 (Navi 22 / gfx1031)',
      display_target: `2560x1440 @ ${config.targetRefreshHz}Hz`,
      esports_profile: config.esportsTitle,
    },
    runtime: {
      backend: config.runtimeBackend,
      rocm_gfx_override: config.runtimeBackend === 'linux-rocm' ? '10.3.0' : null,
      directml_device_id: 0,
      prioritize_gpu_utilization_over_latency: config.prioritizeGpuUtilization,
      ai_vram_cap_gb: config.vramCapGb,
      estimated_total_vram_gb: telemetry.totalUsedGb,
      estimated_free_vram_gb: telemetry.freeHeadroomGb,
      cpu_affinity_mask_ai_threads: telemetry.cpuAffinityMaskHex,
      cpu_threads_reserved_for_game: telemetry.cpuThreadsForGame,
    },
    whisper: {
      engine: config.sttEngine,
      whisper_local_repo: 'https://github.com/drajb/whisper-local',
      whisper_local_serve_cmd: `whisper-local --serve --serve-port ${config.whisperLocalPort}`,
      whisper_local_endpoint: `http://${whisperHost}:${config.whisperLocalPort}/v1/audio/transcriptions`,
      openai_cloud_endpoint: 'https://api.openai.com/v1/audio/translations',
      openai_model: 'whisper-1',
      local_model: config.whisperModel,
      local_compute_type: config.whisperPrecision === 'fp16' ? 'float16' : 'int8_float16',
      chunk_window_sec: config.chunkWindowSec,
      beam_size: config.beamSize,
      task: 'translate',
      target_language: 'en',
      asian_languages_priority: ['ja', 'ko', 'zh', 'vi', 'th', 'id', 'tl', 'hi', 'ms', 'yue'],
    },
    pre_translation: {
      enabled: config.preTranslationEnabled,
      model: config.preTranslationModel,
      execution_device: config.preTranslationDevice,
      quantization: 'int8',
      target_language: config.preTranslationTargetLang,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function generateApplioLocalConfigJson(config: HardwareAndPipelineConfig): string {
  const host = sanitizeLoopbackHost(config.applioLocalHost);
  const payload = {
    repository: 'https://github.com/IAHispano/Applio',
    privacy_mode: config.strictLocalInference ? 'strict_localhost_only' : 'hybrid',
    local_inference_server: {
      enabled: config.applioEnabled,
      host,
      port: config.applioLocalPort,
      bind_external_interfaces: false,
      telemetry_disabled: true,
    },
    gpu_execution: {
      device: config.runtimeBackend === 'windows-directml' ? 'dml:0' : 'cuda:0',
      amd_rocm_override: config.runtimeBackend === 'linux-rocm' ? '10.3.0' : null,
      fp16_half_precision: true,
      batch_gpu_utilization_priority: config.prioritizeGpuUtilization,
    },
    rvc_v2_pipeline: {
      model_file: config.applioModelName,
      f0_method: config.applioPitchExtractor,
      index_rate: config.applioIndexRate,
      pitch_shift_semitones: config.applioPitchShift,
      chunk_ms: config.applioChunkMs,
      crossfade_ms: config.applioCrossfadeMs,
      protect_voiceless: 0.33,
      sample_rate_hz: 48000,
    },
    pre_translation_stage: {
      enabled: config.preTranslationEnabled,
      model_id: config.preTranslationModel,
      target_language: config.preTranslationTargetLang,
      run_before_rvc_inference: true,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function generateDiscordListenerPython(config: HardwareAndPipelineConfig): string {
  const applioHost = sanitizeLoopbackHost(config.applioLocalHost);
  const whisperHost = sanitizeLoopbackHost(config.whisperLocalHost);
  const computeType = config.whisperPrecision === 'fp16' ? 'float16' : 'int8_float16';

  let sttBlock: string;
  if (config.sttEngine === 'whisper-local-server') {
    sttBlock = `# Local drajb/whisper-local OpenAI-compatible HTTP server (100% offline, zero cloud upload)
    # Start server via: whisper-local --serve --serve-port ${config.whisperLocalPort}
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            WHISPER_LOCAL_URL,
            data={"model": "whisper-1", "task": "translate", "response_format": "json"},
            files={"file": ("chunk.wav", wav_bytes, "audio/wav")},
        )
        resp.raise_for_status()
        payload = resp.json()
        return {
            "language": payload.get("language", "auto"),
            "english_text": payload.get("text", "").strip(),
        }`;
  } else if (config.sttEngine === 'whisper-api') {
    sttBlock = `# OpenAI Whisper API (/v1/audio/translations translates all Asian & global languages to English)
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            "https://api.openai.com/v1/audio/translations",
            headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
            data={"model": "whisper-1", "response_format": "verbose_json"},
            files={"file": ("chunk.wav", wav_bytes, "audio/wav")},
        )
        resp.raise_for_status()
        payload = resp.json()
        return {
            "language": payload.get("language", "auto"),
            "english_text": payload.get("text", "").strip(),
        }`;
  } else {
    sttBlock = `# Embedded local faster-whisper inference (zero external cloud calls, batch-tuned for RX 6800M)
    from faster_whisper import WhisperModel
    model = WhisperModel(WHISPER_LOCAL_MODEL, device="auto", compute_type="${computeType}")
    segments, info = model.transcribe(io.BytesIO(wav_bytes), task="translate", beam_size=BEAM_SIZE, vad_filter=True)
    english_text = " ".join(seg.text.strip() for seg in segments).strip()
    return {"language": info.language, "english_text": english_text}`;
  }

  return `"""
Kestrel Voice — Local Discord Voice Channel Listener, drajb/whisper-local & Applio RVC Bridge
Tuned for ASUS ROG Strix G15 Advantage Edition (G513QY: Ryzen 9 5900HX + RX 6800M 12GB)
"""
import asyncio
import io
import os
import sqlite3
import time
import wave
from pathlib import Path
from typing import Dict

import discord
from discord.ext import commands, voice_recv
import httpx

# ---------------------------------------------------------------------------
# Configuration (Generated from Kestrel Voice Workbench)
# ---------------------------------------------------------------------------
DISCORD_BOT_TOKEN = os.environ.get("DISCORD_BOT_TOKEN", "")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
DB_PATH = Path("data/kestrel.db")

STT_ENGINE = "${config.sttEngine}"
WHISPER_LOCAL_URL = "http://${whisperHost}:${config.whisperLocalPort}/v1/audio/transcriptions"
WHISPER_LOCAL_MODEL = "${config.whisperModel}"
CHUNK_WINDOW_SEC = ${config.chunkWindowSec.toFixed(1)}
BEAM_SIZE = ${config.beamSize}
PRE_TRANSLATION_ENABLED = ${config.preTranslationEnabled ? 'True' : 'False'}
PRE_TRANSLATION_MODEL = "${config.preTranslationModel}"
PRE_TRANSLATION_TARGET = "${config.preTranslationTargetLang}"

APPLIO_ENABLED = ${config.applioEnabled ? 'True' : 'False'}
APPLIO_LOCAL_URL = "http://${applioHost}:${config.applioLocalPort}/api/rvc/convert"
APPLIO_F0_METHOD = "${config.applioPitchExtractor}"
APPLIO_MODEL = "${config.applioModelName}"


def init_database() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS local_transcripts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            discord_user_id TEXT NOT NULL,
            speaker_name TEXT NOT NULL,
            channel_name TEXT NOT NULL,
            source_language TEXT NOT NULL,
            source_text TEXT NOT NULL,
            english_text TEXT NOT NULL,
            engine_used TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    conn.commit()
    return conn


def pcm_to_wav_bytes(pcm_bytes: bytes, sample_rate: int = 48000, channels: int = 2) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


async def transcribe_to_english(wav_bytes: bytes) -> Dict[str, str]:
    ${sttBlock}


async def forward_to_local_applio(wav_bytes: bytes) -> bytes:
    """Sends pre-translated audio strictly to local IAHispano/Applio server (127.0.0.1)."""
    if not APPLIO_ENABLED:
        return wav_bytes
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            APPLIO_LOCAL_URL,
            data={
                "model_name": APPLIO_MODEL,
                "f0_method": APPLIO_F0_METHOD,
                "index_rate": "${config.applioIndexRate}",
                "pitch": "${config.applioPitchShift}",
            },
            files={"audio": ("input.wav", wav_bytes, "audio/wav")},
        )
        resp.raise_for_status()
        return resp.content


class SpeakerSink(voice_recv.AudioSink):
    def __init__(self, channel_name: str, db_conn: sqlite3.Connection, loop: asyncio.AbstractEventLoop):
        super().__init__()
        self.channel_name = channel_name
        self.db_conn = db_conn
        self.loop = loop
        self.buffers: Dict[int, bytearray] = {}
        self.last_flush: Dict[int, float] = {}

    def wants_opus(self) -> bool:
        return False

    def write(self, user, data: voice_recv.VoiceData):
        if user is None:
            return
        uid = user.id
        self.buffers.setdefault(uid, bytearray()).extend(data.pcm)
        now = time.monotonic()
        if uid not in self.last_flush:
            self.last_flush[uid] = now
            return
        if now - self.last_flush[uid] >= CHUNK_WINDOW_SEC:
            raw_pcm = bytes(self.buffers[uid])
            self.buffers[uid].clear()
            self.last_flush[uid] = now
            asyncio.run_coroutine_threadsafe(
                self.process_speaker_chunk(user, raw_pcm), self.loop
            )

    async def process_speaker_chunk(self, user, raw_pcm: bytes):
        wav_bytes = pcm_to_wav_bytes(raw_pcm)
        result = await transcribe_to_english(wav_bytes)
        if not result["english_text"]:
            return
        self.db_conn.execute(
            """
            INSERT INTO local_transcripts
            (discord_user_id, speaker_name, channel_name, source_language, source_text, english_text, engine_used)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(user.id),
                user.display_name,
                self.channel_name,
                result["language"],
                result["english_text"],
                result["english_text"],
                STT_ENGINE,
            ),
        )
        self.db_conn.commit()
        print(f"[{user.display_name} | {result['language']}] {result['english_text']}")

    def cleanup(self):
        self.buffers.clear()


intents = discord.Intents.default()
intents.voice_states = True
intents.message_content = True
bot = commands.Bot(command_prefix="!", intents=intents)


@bot.command()
async def join(ctx):
    if not ctx.author.voice:
        await ctx.send("Join a Discord voice channel first.")
        return
    vc = await ctx.author.voice.channel.connect(cls=voice_recv.VoiceRecvClient)
    db_conn = init_database()
    vc.listen(SpeakerSink(ctx.author.voice.channel.name, db_conn, bot.loop))
    await ctx.send(f"Kestrel Voice listening on #{ctx.author.voice.channel.name} ({STT_ENGINE}).")


if __name__ == "__main__":
    if not DISCORD_BOT_TOKEN:
        raise RuntimeError("Set DISCORD_BOT_TOKEN in your environment before launching.")
    bot.run(DISCORD_BOT_TOKEN)
`;
}

export function generateRunLauncherScript(config: HardwareAndPipelineConfig): string {
  const telemetry = calculateG513qyTelemetry(config);
  const applioHost = sanitizeLoopbackHost(config.applioLocalHost);
  const whisperHost = sanitizeLoopbackHost(config.whisperLocalHost);
  const usesWhisperLocal = config.sttEngine === 'whisper-local-server';

  if (config.runtimeBackend === 'linux-rocm') {
    return `#!/usr/bin/env bash
# Kestrel Voice — ASUS ROG Strix G15 Advantage Edition (G513QY) ROCm Launcher
set -euo pipefail

# Required for AMD Radeon RX 6800M (Navi 22 / gfx1031) under ROCm 6.x
export HSA_OVERRIDE_GFX_VERSION=10.3.0
export PYTORCH_HIP_ALLOC_CONF="max_split_size_mb:256,garbage_collection_threshold:0.8"
export OMP_NUM_THREADS=${telemetry.cpuThreadsForAudioAi}
${
  usesWhisperLocal
    ? `
echo "Starting drajb/whisper-local OpenAI-compatible server on http://${whisperHost}:${config.whisperLocalPort}..."
taskset -c 12-15 whisper-local --serve --serve-port ${config.whisperLocalPort} &
`
    : ''
}
echo "Starting local IAHispano/Applio server on http://${applioHost}:${config.applioLocalPort} (strict localhost)..."
taskset -c 12-15 python3 ./Applio/app.py --listen-host ${applioHost} --port ${config.applioLocalPort} --no-autolaunch &

echo "Starting Kestrel Discord Voice Listener (AI VRAM cap: ${config.vramCapGb.toFixed(1)} GB)..."
taskset -c 12-15 python3 discord_voice_listener.py
`;
  }

  return `@echo off
REM Kestrel Voice — ASUS ROG Strix G15 Advantage Edition (G513QY) Windows 11 DirectML Launcher
REM Pins AI voice pipeline to Ryzen 9 5900HX threads (${telemetry.cpuAffinityMaskHex}) to protect 1440p ${config.targetRefreshHz}Hz Esports frame pacing

set ORT_DML_DEVICE_ID=0
set OMP_NUM_THREADS=${telemetry.cpuThreadsForAudioAi}
set KESTREL_VRAM_CAP_GB=${config.vramCapGb.toFixed(1)}
${
  usesWhisperLocal
    ? `
echo [Kestrel Voice] Launching drajb/whisper-local OpenAI-compatible server (${whisperHost}:${config.whisperLocalPort})...
start "Whisper-Local-Server" /affinity ${telemetry.cpuAffinityMaskHex} /belownormal cmd /c "whisper-local --serve --serve-port ${config.whisperLocalPort}"
`
    : ''
}
echo [Kestrel Voice] Launching local IAHispano/Applio inference server (${applioHost}:${config.applioLocalPort})...
start "Applio-Local" /affinity ${telemetry.cpuAffinityMaskHex} /belownormal cmd /c "cd /d Applio && runtime\\python.exe app.py --listen-host ${applioHost} --port ${config.applioLocalPort}"

echo [Kestrel Voice] Launching Discord Voice Listener (${config.sttEngine})...
start "Kestrel-Listener" /affinity ${telemetry.cpuAffinityMaskHex} /belownormal cmd /c "python discord_voice_listener.py"
`;
}

export function generateExportFileContent(
  fileName: ExportableFileName,
  config: HardwareAndPipelineConfig
): { content: string; contentType: string } {
  switch (fileName) {
    case 'discord_voice_listener.py':
      return {
        content: generateDiscordListenerPython(config),
        contentType: 'text/x-python; charset=utf-8',
      };
    case 'whisper_local_config.yaml':
      return {
        content: generateWhisperLocalYaml(config),
        contentType: 'text/yaml; charset=utf-8',
      };
    case 'g513qy_tuning.json':
      return {
        content: generateG513qyTuningJson(config),
        contentType: 'application/json; charset=utf-8',
      };
    case 'applio_local_config.json':
      return {
        content: generateApplioLocalConfigJson(config),
        contentType: 'application/json; charset=utf-8',
      };
    case 'run_g513qy.bat':
      return {
        content: generateRunLauncherScript(config),
        contentType: 'text/plain; charset=utf-8',
      };
  }
}
