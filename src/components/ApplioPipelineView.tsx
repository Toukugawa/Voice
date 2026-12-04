import React, { useState } from 'react';
import { ArrowRight, Check, ExternalLink, Lock, Play, Save, Volume2 } from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type ApplioPitchExtractor,
  type AsianLanguageCode,
  type HardwareAndPipelineConfig,
  type VramBreakdown,
} from '../types/kestrel';

interface ApplioPipelineViewProps {
  config: HardwareAndPipelineConfig;
  telemetry: VramBreakdown;
  onConfigChange: (patch: Partial<HardwareAndPipelineConfig>) => void;
  onPersistConfig: () => Promise<void>;
}

const APPLIO_MODELS = [
  'kestrel_clean_v2_48k.pth',
  'jp_caster_v2_48k.pth',
  'kr_clean_studio_48k.pth',
  'sea_neutral_v2_48k.pth',
  'en_broadcast_v2_48k.pth',
];

export function ApplioPipelineView({
  config,
  telemetry,
  onConfigChange,
  onPersistConfig,
}: ApplioPipelineViewProps) {
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  // Live Pre-Translation Sandbox State
  const [sandboxInput, setSandboxInput] = useState(
    '敵がAショートから二人詰めてるよ、フラッシュ頼む！'
  );
  const [sandboxTargetLang, setSandboxTargetLang] = useState<AsianLanguageCode>(
    config.preTranslationTargetLang
  );
  const [synthesizeVoice, setSynthesizeVoice] = useState(true);
  const [runningSandbox, setRunningSandbox] = useState(false);
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [sandboxResult, setSandboxResult] = useState<{
    detectedLanguage: string;
    targetLanguage: string;
    translatedText: string;
    translationLatencyMs: number;
    audioUrl: string | null;
    audioLatencyMs: number | null;
  } | null>(null);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onPersistConfig();
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const runPreTranslationSandbox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sandboxInput.trim()) {
      setSandboxError('Enter an input phrase to test lightweight pre-translation.');
      return;
    }
    setRunningSandbox(true);
    setSandboxError(null);
    try {
      const res = await fetch('/api/pretranslate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sandboxInput.trim(),
          targetLanguage: sandboxTargetLang,
          synthesizeVoice,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pre-translation failed');
      setSandboxResult({
        detectedLanguage: data.detectedLanguage,
        targetLanguage: data.targetLanguage,
        translatedText: data.translatedText,
        translationLatencyMs: data.translationLatencyMs,
        audioUrl: data.synthesizedAudio?.base64
          ? `data:${data.synthesizedAudio.mimeType};base64,${data.synthesizedAudio.base64}`
          : null,
        audioLatencyMs: data.synthesizedAudio?.latencyMs ?? null,
      });
    } catch (err) {
      setSandboxError(err instanceof Error ? err.message : 'Unable to run pre-translation.');
    } finally {
      setRunningSandbox(false);
    }
  };

  const playAudio = (url: string) => {
    const audio = new Audio(url);
    audio.play().catch(() => undefined);
  };

  return (
    <div className="space-y-6">
      {/* Architecture Chain Overview */}
      <section className="rounded-lg border border-white/[0.08] bg-[#111827] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Local Applio RVC v2 &amp; Pre-Processing Audio Translation Pipeline
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Integrates{' '}
              <a
                href="https://github.com/IAHispano/Applio"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-400 underline-offset-2 hover:underline"
              >
                IAHispano/Applio
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>{' '}
              bound strictly to localhost for private, local RX 6800M inference.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-500 disabled:opacity-50"
          >
            {savedOk ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Pipeline Saved
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? 'Saving...' : 'Save Pipeline Settings'}
              </>
            )}
          </button>
        </div>

        {/* 4-Stage Horizontal Chain (Hairline-Divided, No Nested Boxes) */}
        <div className="mt-5 grid grid-cols-1 divide-y divide-white/[0.07] md:grid-cols-4 md:divide-x md:divide-y-0">
          <div className="py-3 md:py-1 md:pr-5">
            <div className="font-mono-tabular text-[11px] text-slate-500">01. Capture</div>
            <div className="mt-1 text-sm font-semibold text-slate-100">User Mic / Discord PCM</div>
            <p className="mt-1 text-xs text-slate-400">
              48 kHz stereo SSRC stream + Silero VAD segmentation
            </p>
          </div>

          <div className="py-3 md:px-5 md:py-1">
            <div className="flex items-center justify-between font-mono-tabular text-[11px] text-slate-500">
              <span>02. Pre-Translate</span>
              <span className={config.preTranslationEnabled ? 'text-emerald-400' : 'text-slate-500'}>
                {config.preTranslationEnabled ? 'Active' : 'Bypassed'}
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-100">
              {config.preTranslationModel}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Lightweight INT8 translation to {config.preTranslationTargetLang.toUpperCase()} before RVC
            </p>
          </div>

          <div className="py-3 md:px-5 md:py-1">
            <div className="flex items-center justify-between font-mono-tabular text-[11px] text-slate-500">
              <span>03. Local RVC v2</span>
              <span className={config.applioEnabled ? 'text-blue-400' : 'text-slate-500'}>
                {telemetry.applioRvcGb.toFixed(2)} GB VRAM
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-100">
              Applio ({config.applioPitchExtractor.toUpperCase()})
            </div>
            <p className="mt-1 font-mono-tabular text-xs text-slate-400">
              http://{config.applioLocalHost}:{config.applioLocalPort}
            </p>
          </div>

          <div className="py-3 md:py-1 md:pl-5">
            <div className="font-mono-tabular text-[11px] text-slate-500">04. Output</div>
            <div className="mt-1 text-sm font-semibold text-slate-100">Virtual Cable / Archive</div>
            <p className="mt-1 text-xs text-slate-400">
              Routes converted voice to Discord + logs English to SQLite
            </p>
          </div>
        </div>
      </section>

      {/* Two-Column Split: Local Applio Config + Live Pre-Translation Sandbox */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Applio Local Inference Parameters */}
        <section className="space-y-5 rounded-lg border border-white/[0.08] bg-[#111827] p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Applio Local Inference Configuration
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Runs 100% locally on RX 6800M — zero voice audio leaves your laptop.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 whitespace-nowrap shrink-0">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Localhost Only
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-3 sm:col-span-2">
              <div>
                <label htmlFor="applio-enable-toggle" className="text-xs font-medium text-slate-200">
                  Enable Local Applio RVC v2 Processing
                </label>
                <p className="text-[11px] text-slate-500">
                  Routes pre-translated user voice through your local Applio endpoint
                </p>
              </div>
              <input
                id="applio-enable-toggle"
                type="checkbox"
                checked={config.applioEnabled}
                onChange={(e) => onConfigChange({ applioEnabled: e.target.checked })}
                className="h-4 w-4 accent-blue-600"
              />
            </div>

            <div>
              <label htmlFor="applio-host" className="mb-1.5 block text-xs text-slate-400">
                Local Bind Host (Strict Privacy)
              </label>
              <select
                id="applio-host"
                value={config.applioLocalHost}
                onChange={(e) => onConfigChange({ applioLocalHost: e.target.value })}
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono-tabular text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="127.0.0.1">127.0.0.1 (Loopback Only)</option>
                <option value="localhost">localhost (Loopback Only)</option>
              </select>
            </div>

            <div>
              <label htmlFor="applio-port" className="mb-1.5 block text-xs text-slate-400">
                Local Inference Port
              </label>
              <input
                id="applio-port"
                type="number"
                min={1024}
                max={65535}
                value={config.applioLocalPort}
                onChange={(e) =>
                  onConfigChange({ applioLocalPort: parseInt(e.target.value, 10) || 6969 })
                }
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono-tabular text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="applio-f0" className="mb-1.5 block text-xs text-slate-400">
                F0 Pitch Extractor
              </label>
              <select
                id="applio-f0"
                value={config.applioPitchExtractor}
                onChange={(e) =>
                  onConfigChange({
                    applioPitchExtractor: e.target.value as ApplioPitchExtractor,
                  })
                }
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="rmvpe">RMVPE (Best · 2.15 GB)</option>
                <option value="fcpe">FCPE (Balanced · 1.55 GB)</option>
                <option value="crepe-tiny">Crepe-Tiny (1.25 GB)</option>
              </select>
            </div>

            <div>
              <label htmlFor="applio-model" className="mb-1.5 block text-xs text-slate-400">
                RVC v2 Voice Checkpoint (.pth)
              </label>
              <select
                id="applio-model"
                value={config.applioModelName}
                onChange={(e) => onConfigChange({ applioModelName: e.target.value })}
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono-tabular text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {APPLIO_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-4 border-t border-white/[0.07] pt-4">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <label htmlFor="applio-chunk-slider" className="text-slate-300">
                  Applio Batch Chunk Size (Higher = Better RX 6800M Utilization)
                </label>
                <span className="font-mono-tabular text-blue-300">{config.applioChunkMs} ms</span>
              </div>
              <input
                id="applio-chunk-slider"
                type="range"
                min={160}
                max={520}
                step={20}
                value={config.applioChunkMs}
                onChange={(e) =>
                  onConfigChange({ applioChunkMs: parseInt(e.target.value, 10) })
                }
                className="w-full accent-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <label htmlFor="applio-index-slider" className="text-slate-300">
                    FAISS Index Rate
                  </label>
                  <span className="font-mono-tabular text-blue-300">
                    {config.applioIndexRate.toFixed(2)}
                  </span>
                </div>
                <input
                  id="applio-index-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={config.applioIndexRate}
                  onChange={(e) =>
                    onConfigChange({ applioIndexRate: parseFloat(e.target.value) })
                  }
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <label htmlFor="applio-pitch-slider" className="text-slate-300">
                    Pitch Shift (Semitones)
                  </label>
                  <span className="font-mono-tabular text-blue-300">
                    {config.applioPitchShift > 0
                      ? `+${config.applioPitchShift}`
                      : config.applioPitchShift}
                  </span>
                </div>
                <input
                  id="applio-pitch-slider"
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={config.applioPitchShift}
                  onChange={(e) =>
                    onConfigChange({ applioPitchShift: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right: Lightweight Pre-Translation Audio Sandbox */}
        <section className="flex flex-col justify-between space-y-5 rounded-lg border border-white/[0.08] bg-[#111827] p-5 lg:col-span-6">
          <div className="space-y-4">
            <div className="border-b border-white/[0.08] pb-3">
              <h3 className="text-sm font-semibold text-slate-100">
                Pre-Processing Audio Translation Sandbox
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Test translating user voice input with the lightweight translation stage before feeding audio into Applio RVC.
              </p>
            </div>

            <form onSubmit={runPreTranslationSandbox} className="space-y-4">
              <div>
                <label
                  htmlFor="sandbox-input"
                  className="mb-1.5 block text-xs font-medium text-slate-400"
                >
                  Source User Speech (Any Asian or Global Language)
                </label>
                <textarea
                  id="sandbox-input"
                  rows={3}
                  value={sandboxInput}
                  onChange={(e) => setSandboxInput(e.target.value)}
                  className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[180px] flex-1">
                  <label
                    htmlFor="sandbox-target-lang"
                    className="mb-1.5 block text-xs font-medium text-slate-400"
                  >
                    Pre-Translated Output Language
                  </label>
                  <select
                    id="sandbox-target-lang"
                    value={sandboxTargetLang}
                    onChange={(e) =>
                      setSandboxTargetLang(e.target.value as AsianLanguageCode)
                    }
                    className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label} ({l.nativeName})
                      </option>
                    ))}
                  </select>
                </div>

                <label className="inline-flex h-9 cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={synthesizeVoice}
                    onChange={(e) => setSynthesizeVoice(e.target.checked)}
                    className="h-3.5 w-3.5 accent-blue-600"
                  />
                  Generate WAV for Applio
                </label>

                <button
                  type="submit"
                  disabled={runningSandbox}
                  className="inline-flex h-9 items-center gap-2 rounded-md bg-slate-100 px-4 text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0 transition-colors hover:bg-white disabled:opacity-50"
                >
                  {runningSandbox ? 'Running...' : 'Run Pre-Translation'}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </form>

            {sandboxError && (
              <p role="alert" className="text-xs text-red-400">
                {sandboxError}
              </p>
            )}

            {sandboxResult && (
              <div
                data-testid="pretranslation-sandbox-result"
                className="space-y-3 rounded-md border border-white/10 bg-[#0B0F17] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Detected: <strong className="text-slate-200">{sandboxResult.detectedLanguage}</strong>{' '}
                    → Target: <strong className="text-slate-200">{sandboxResult.targetLanguage}</strong>
                  </span>
                  <span className="font-mono-tabular">
                    {sandboxResult.translationLatencyMs} ms translation
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-100">
                  {sandboxResult.translatedText}
                </p>
                {sandboxResult.audioUrl && (
                  <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <Volume2 className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                      Translated WAV ready for Applio ({config.applioModelName})
                    </span>
                    <button
                      type="button"
                      onClick={() => playAudio(sandboxResult.audioUrl!)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 text-xs font-medium text-blue-200 whitespace-nowrap shrink-0 hover:bg-blue-500/25"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      Play Translated Audio
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.07] pt-3 text-xs text-slate-500">
            Local deployment uses <span className="font-mono-tabular text-slate-300">CTranslate2 INT8</span>{' '}
            ({config.preTranslationModel}) prior to Applio RVC inference so non-English mic input can be converted into translated target speech offline.
          </div>
        </section>
      </div>
    </div>
  );
}
