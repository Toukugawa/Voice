import React, { useState } from 'react';
import { Check, Cpu, Save } from 'lucide-react';
import {
  ESPORTS_PROFILES,
  G513QY_PRESETS,
  RX_6800M_VRAM_TOTAL_GB,
  RYZEN_5900HX_THREADS,
} from '../utils/hardwareOptimizer';
import type {
  DevicePlacement,
  EsportsTitleId,
  HardwareAndPipelineConfig,
  PreTranslationModelId,
  RuntimeBackend,
  SttEngineMode,
  VramBreakdown,
  WhisperModelSize,
} from '../types/kestrel';

interface HardwareTunerViewProps {
  config: HardwareAndPipelineConfig;
  telemetry: VramBreakdown;
  onConfigChange: (next: Partial<HardwareAndPipelineConfig>) => void;
  onPersistConfig: () => Promise<void>;
}

export function HardwareTunerView({
  config,
  telemetry,
  onConfigChange,
  onPersistConfig,
}: HardwareTunerViewProps) {
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onPersistConfig();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  const segments = [
    { label: 'Esports 1440p', gb: telemetry.esportsGameGb, color: 'bg-slate-400' },
    { label: 'OS & Discord', gb: telemetry.desktopAndDiscordGb, color: 'bg-slate-600' },
    { label: 'Whisper STT', gb: telemetry.whisperLocalGb, color: 'bg-blue-500' },
    { label: 'Applio RVC', gb: telemetry.applioRvcGb, color: 'bg-sky-400' },
    { label: 'Pre-Translator', gb: telemetry.preTranslatorGb, color: 'bg-emerald-500' },
  ].filter((s) => s.gb > 0);

  return (
    <div className="space-y-6">
      {/* Header & Presets */}
      <section className="rounded-lg border border-white/[0.08] bg-[#111827] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              ROG Strix G15 Advantage Edition (G513QY) Optimization Profile
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Ryzen 9 5900HX (8C/16T) · Radeon RX 6800M (12 GB GDDR6, Navi 22 gfx1031) · 1440p{' '}
              {config.targetRefreshHz}Hz Esports Stability
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-500 disabled:opacity-50"
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Profile Saved
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? 'Saving...' : 'Save Hardware Profile'}
              </>
            )}
          </button>
        </div>

        {/* Preset Segmented Switcher */}
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="G513QY Optimization Presets">
          {Object.keys(G513QY_PRESETS).map((presetName) => {
            const active = config.profileName === presetName;
            return (
              <button
                key={presetName}
                type="button"
                onClick={() => onConfigChange(G513QY_PRESETS[presetName])}
                className={`rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                    : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:border-white/20 hover:text-slate-200'
                }`}
              >
                {presetName}
              </button>
            );
          })}
        </div>

        {/* Key Metric Strip */}
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/[0.08] pt-5 lg:grid-cols-4">
          <div>
            <span className="text-xs text-slate-400">RX 6800M Total VRAM</span>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-slate-100">
              {telemetry.totalUsedGb.toFixed(2)}{' '}
              <span className="text-xs font-normal text-slate-400">
                / {RX_6800M_VRAM_TOTAL_GB.toFixed(0)} GB
              </span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              {telemetry.freeHeadroomGb.toFixed(2)} GB free headroom
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-400">1440p {config.targetRefreshHz}Hz Stability</span>
            <div
              className={`mt-1 text-lg font-semibold ${
                telemetry.frameTimeRisk === 'Stutter Risk'
                  ? 'text-red-400'
                  : telemetry.frameTimeRisk === 'Tight Headroom'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {telemetry.frameTimeRisk}
            </div>
            <div className="mt-0.5 font-mono-tabular text-xs text-slate-500">
              Est. {telemetry.estimated1PctLowFps} FPS (1% low)
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-400">GPU Batch Utilization</span>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-slate-100">
              {telemetry.estimatedGpuBatchEfficiencyPct}%
            </div>
            <div className="mt-0.5 font-mono-tabular text-xs text-slate-500">
              Est. {telemetry.estimatedEndToEndLatencyMs} ms pipeline latency
            </div>
          </div>

          <div>
            <span className="text-xs text-slate-400">5900HX Thread Pinning</span>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-slate-100">
              {telemetry.cpuThreadsForGame} Game / {telemetry.cpuThreadsForAudioAi} AI
            </div>
            <div className="mt-0.5 font-mono-tabular text-xs text-slate-500">
              Mask {telemetry.cpuAffinityMaskHex}
            </div>
          </div>
        </div>

        {/* 12 GB GDDR6 Segmented Bar */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span>RX 6800M 12 GB GDDR6 Allocation</span>
            <span className="font-mono-tabular">
              AI Workload: {telemetry.aiWorkloadGb.toFixed(2)} GB / Cap {config.vramCapGb.toFixed(1)} GB
            </span>
          </div>
          <div
            data-testid="vram-allocation-bar"
            className="flex h-3.5 w-full overflow-hidden rounded bg-[#0B0F17] ring-1 ring-white/10"
          >
            {segments.map((seg) => {
              const pct = Math.min(100, (seg.gb / RX_6800M_VRAM_TOTAL_GB) * 100);
              return (
                <div
                  key={seg.label}
                  className={`${seg.color} h-full border-r border-[#0B0F17]/60 transition-all duration-200`}
                  style={{ width: `${pct}%` }}
                  title={`${seg.label}: ${seg.gb.toFixed(2)} GB`}
                />
              );
            })}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-400">
            {segments.map((seg) => (
              <div key={seg.label} className="flex items-center gap-1.5">
                <span className={`inline-block h-2.5 w-2.5 rounded-xs ${seg.color}`} aria-hidden="true" />
                <span>{seg.label}</span>
                <span className="font-mono-tabular text-slate-200">{seg.gb.toFixed(2)} GB</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Two-Column Tuning Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: GPU Utilization vs Latency Trade-off & Whisper Tuning */}
        <section className="space-y-5 rounded-lg border border-white/[0.08] bg-[#111827] p-5">
          <div className="border-b border-white/[0.08] pb-3">
            <h3 className="text-sm font-semibold text-slate-100">
              GPU Utilization vs. Latency Trade-off
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Use more RX 6800M VRAM and larger batch chunks to maximize GPU efficiency and Asian recognition accuracy.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tuner-esports-title" className="mb-1.5 block text-xs text-slate-400">
                Active Esports Title (1440p)
              </label>
              <select
                id="tuner-esports-title"
                value={config.esportsTitle}
                onChange={(e) =>
                  onConfigChange({ esportsTitle: e.target.value as EsportsTitleId })
                }
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {Object.entries(ESPORTS_PROFILES).map(([id, prof]) => (
                  <option key={id} value={id}>
                    {prof.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tuner-backend" className="mb-1.5 block text-xs text-slate-400">
                RX 6800M Runtime Backend
              </label>
              <select
                id="tuner-backend"
                value={config.runtimeBackend}
                onChange={(e) =>
                  onConfigChange({ runtimeBackend: e.target.value as RuntimeBackend })
                }
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="windows-directml">Windows 11 DirectML</option>
                <option value="linux-rocm">Linux ROCm 6.x (gfx1031)</option>
              </select>
            </div>

            <div>
              <label htmlFor="tuner-stt-engine" className="mb-1.5 block text-xs text-slate-400">
                Whisper Inference Mode
              </label>
              <select
                id="tuner-stt-engine"
                value={config.sttEngine}
                onChange={(e) =>
                  onConfigChange({ sttEngine: e.target.value as SttEngineMode })
                }
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="whisper-local-server">drajb/whisper-local (127.0.0.1)</option>
                <option value="whisper-api">OpenAI Whisper API (0.12 GB)</option>
                <option value="local-faster-whisper">Embedded faster-whisper</option>
              </select>
            </div>

            <div>
              <label htmlFor="tuner-whisper-model" className="mb-1.5 block text-xs text-slate-400">
                Local Whisper Checkpoint
              </label>
              <select
                id="tuner-whisper-model"
                disabled={config.sttEngine === 'whisper-api'}
                value={config.whisperModel}
                onChange={(e) =>
                  onConfigChange({ whisperModel: e.target.value as WhisperModelSize })
                }
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 disabled:opacity-45 focus:border-blue-500 focus:outline-none"
              >
                <option value="large-v3">large-v3 (FP16 · 3.15 GB)</option>
                <option value="large-v3-turbo">large-v3-turbo (1.85 GB)</option>
                <option value="medium">medium (1.55 GB)</option>
                <option value="small">small (0.65 GB)</option>
              </select>
            </div>

            {config.sttEngine === 'whisper-local-server' && (
              <>
                <div>
                  <label htmlFor="tuner-wl-host" className="mb-1.5 block text-xs text-slate-400">
                    whisper-local Host (Loopback)
                  </label>
                  <select
                    id="tuner-wl-host"
                    value={config.whisperLocalHost}
                    onChange={(e) => onConfigChange({ whisperLocalHost: e.target.value })}
                    className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono-tabular text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="127.0.0.1">127.0.0.1 (Loopback Only)</option>
                    <option value="localhost">localhost (Loopback Only)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="tuner-wl-port" className="mb-1.5 block text-xs text-slate-400">
                    whisper-local --serve-port
                  </label>
                  <input
                    id="tuner-wl-port"
                    type="number"
                    min={1024}
                    max={65535}
                    value={config.whisperLocalPort}
                    onChange={(e) =>
                      onConfigChange({ whisperLocalPort: parseInt(e.target.value, 10) || 7777 })
                    }
                    className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono-tabular text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>

          {/* Sliders */}
          <div className="space-y-4 border-t border-white/[0.07] pt-4">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <label htmlFor="chunk-window-slider" className="text-slate-300">
                  Audio Batch Chunk Window (GPU Utilization vs. Latency)
                </label>
                <span className="font-mono-tabular text-blue-300">
                  {config.chunkWindowSec.toFixed(1)}s
                </span>
              </div>
              <input
                id="chunk-window-slider"
                type="range"
                min={1.5}
                max={6.0}
                step={0.5}
                value={config.chunkWindowSec}
                onChange={(e) => onConfigChange({ chunkWindowSec: parseFloat(e.target.value) })}
                className="w-full accent-blue-600"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                <span>1.5s (Lower latency)</span>
                <span>6.0s (Higher GPU utilization &amp; context)</span>
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <label htmlFor="vram-cap-slider" className="text-slate-300">
                  AI Workload VRAM Ceiling (Leaves room for 1440p 180Hz)
                </label>
                <span className="font-mono-tabular text-blue-300">
                  {config.vramCapGb.toFixed(1)} GB
                </span>
              </div>
              <input
                id="vram-cap-slider"
                type="range"
                min={3.5}
                max={9.5}
                step={0.5}
                value={config.vramCapGb}
                onChange={(e) => onConfigChange({ vramCapGb: parseFloat(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <label htmlFor="gpu-priority-toggle" className="text-xs text-slate-300">
                Prioritize RX 6800M batch utilization over sub-second latency
              </label>
              <input
                id="gpu-priority-toggle"
                type="checkbox"
                checked={config.prioritizeGpuUtilization}
                onChange={(e) =>
                  onConfigChange({ prioritizeGpuUtilization: e.target.checked })
                }
                className="h-4 w-4 rounded border-white/20 bg-[#0B0F17] accent-blue-600"
              />
            </div>
          </div>
        </section>

        {/* Right: Lightweight Pre-Translator Offload & 5900HX Thread Map */}
        <section className="space-y-5 rounded-lg border border-white/[0.08] bg-[#111827] p-5">
          <div className="border-b border-white/[0.08] pb-3">
            <h3 className="text-sm font-semibold text-slate-100">
              Ryzen 9 5900HX Thread Allocation &amp; Pre-Translation Placement
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Balance CTranslate2 INT8 pre-translation between RX 6800M VRAM and unused Zen 3 threads.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tuner-pretrans-model" className="mb-1.5 block text-xs text-slate-400">
                Lightweight Translation Model
              </label>
              <select
                id="tuner-pretrans-model"
                value={config.preTranslationModel}
                onChange={(e) =>
                  onConfigChange({
                    preTranslationModel: e.target.value as PreTranslationModelId,
                  })
                }
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="nllb-200-distilled-600m">NLLB-200 600M (0.85 GB)</option>
                <option value="m2m100-418m">M2M100 418M INT8 (0.68 GB)</option>
                <option value="marian-mt-asia">MarianMT Asian (0.42 GB)</option>
              </select>
            </div>

            <div>
              <label htmlFor="tuner-pretrans-device" className="mb-1.5 block text-xs text-slate-400">
                Pre-Translation Compute Target
              </label>
              <select
                id="tuner-pretrans-device"
                value={config.preTranslationDevice}
                onChange={(e) =>
                  onConfigChange({
                    preTranslationDevice: e.target.value as DevicePlacement,
                  })
                }
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="gpu-6800m">RX 6800M VRAM (Fastest)</option>
                <option value="cpu-5900hx">5900HX CPU INT8 (0 VRAM)</option>
              </select>
            </div>
          </div>

          {/* 16-Thread Visual Map */}
          <div className="space-y-2 border-t border-white/[0.07] pt-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                Ryzen 9 5900HX Logical Threads (T0–T15)
              </span>
              <span className="font-mono-tabular">Affinity {telemetry.cpuAffinityMaskHex}</span>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {Array.from({ length: RYZEN_5900HX_THREADS }, (_, idx) => {
                const isAi = idx >= telemetry.cpuThreadsForGame;
                return (
                  <div
                    key={idx}
                    className={`rounded border px-2 py-1.5 text-center font-mono-tabular text-[11px] ${
                      isAi
                        ? 'border-blue-500/40 bg-blue-500/15 text-blue-200'
                        : 'border-white/[0.07] bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    T{idx}
                    <div className="text-[10px] opacity-80">{isAi ? 'AI' : 'Game'}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Engineering Advisory List */}
          <div className="space-y-2 border-t border-white/[0.07] pt-4">
            <span className="block text-xs font-medium text-slate-300">
              G513QY Runtime Advisories
            </span>
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
              {telemetry.advisoryNotes.map((note, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="font-mono-tabular text-slate-500">0{idx + 1}.</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
