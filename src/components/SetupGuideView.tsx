import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import {
  ALLOWED_EXPORT_FILES,
  generateExportFileContent,
  type ExportableFileName,
} from '../utils/configGenerator';
import type { HardwareAndPipelineConfig, ServerCapabilities } from '../types/kestrel';

interface SetupGuideViewProps {
  config: HardwareAndPipelineConfig;
  capabilities: ServerCapabilities | null;
}

export function SetupGuideView({ config, capabilities }: SetupGuideViewProps) {
  const [activeFile, setActiveFile] = useState<ExportableFileName>('discord_voice_listener.py');
  const [copied, setCopied] = useState(false);

  const previewContent = useMemo(
    () => generateExportFileContent(activeFile, config).content,
    [activeFile, config]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(previewContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if restricted in headless context
    }
  };

  return (
    <div className="space-y-6">
      {/* Server Environment Readiness */}
      <section className="rounded-lg border border-white/[0.08] bg-[#111827] p-5">
        <div className="border-b border-white/[0.08] pb-4">
          <h2 className="text-base font-semibold text-slate-100">
            OpenAI Whisper API &amp; Local G513QY Deployment Guide
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Configure server-side credentials via environment variables (Settings &gt; Secrets or local{' '}
            <code className="font-mono-tabular text-slate-300">.env</code>) and export your hardware-tuned Discord + Applio bundle.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 divide-y divide-white/[0.07] md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="py-3 md:py-1 md:pr-5">
            <div className="text-xs text-slate-400">OpenAI Whisper API (OPENAI_API_KEY)</div>
            <div
              className={`mt-1 text-sm font-semibold ${
                capabilities?.openaiWhisperConfigured ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {capabilities?.openaiWhisperConfigured
                ? 'Configured on Server'
                : 'Awaiting Server Secret'}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Used for <code className="font-mono-tabular">/v1/audio/translations</code> (all Asian languages → English).
            </p>
          </div>

          <div className="py-3 md:px-5 md:py-1">
            <div className="text-xs text-slate-400">Built-In Audio Fallback (GEMINI_API_KEY)</div>
            <div
              className={`mt-1 text-sm font-semibold ${
                capabilities?.geminiConfigured ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {capabilities?.geminiConfigured ? 'Active on Server' : 'Not Configured'}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Powers live browser mic transcription &amp; pre-translation audio preview automatically.
            </p>
          </div>

          <div className="py-3 md:py-1 md:pl-5">
            <div className="text-xs text-slate-400">Local Searchable Database</div>
            <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-100">
              {capabilities?.sqlitePath || 'data/kestrel.db'}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              SQLite WAL database with speaker identification and full-text filtering.
            </p>
          </div>
        </div>
      </section>

      {/* Editorial Numbered Setup Steps */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="space-y-3 rounded-lg border border-white/[0.08] bg-[#111827] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            01. drajb/whisper-local &amp; Whisper API
          </h3>
          <ol className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li>
              1. <strong>100% Offline Local Server:</strong> Clone{' '}
              <a
                href="https://github.com/drajb/whisper-local"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-400 hover:underline"
              >
                github.com/drajb/whisper-local
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>{' '}
              and install locally:
              <pre className="mt-1.5 overflow-x-auto rounded border border-white/[0.07] bg-[#0B0F17] p-2.5 font-mono-tabular text-[11px] text-slate-200">
                git clone https://github.com/drajb/whisper-local.git{'\n'}
                cd whisper-local &amp;&amp; pip install -e .{'\n'}
                whisper-local --serve --serve-port {config.whisperLocalPort}
              </pre>
            </li>
            <li>
              2. Exposes an OpenAI-compatible endpoint at{' '}
              <code className="font-mono-tabular text-blue-300">
                http://{config.whisperLocalHost}:{config.whisperLocalPort}/v1/audio/transcriptions
              </code>{' '}
              powered by <code className="font-mono-tabular text-slate-200">faster-whisper</code> (zero cloud audio upload).
            </li>
            <li>
              3. <strong>Optional Cloud Mode:</strong> Add{' '}
              <code className="font-mono-tabular text-blue-300">OPENAI_API_KEY</code> to your server{' '}
              <code className="font-mono-tabular">.env</code> (or Settings &gt; Secrets) and switch the engine to OpenAI Whisper API (<code className="font-mono-tabular">whisper-1</code>) to save ~1.7 GB RX 6800M VRAM.
            </li>
          </ol>
        </section>

        <section className="space-y-3 rounded-lg border border-white/[0.08] bg-[#111827] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            02. Discord Voice Receive Bot
          </h3>
          <ol className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li>
              1. Open the Discord Developer Portal, create a bot application, and enable{' '}
              <code className="font-mono-tabular text-slate-200">Message Content Intent</code> and
              voice channel connect/speak permissions.
            </li>
            <li>
              2. Install Python 3.10+ dependencies locally:
              <pre className="mt-1.5 overflow-x-auto rounded border border-white/[0.07] bg-[#0B0F17] p-2.5 font-mono-tabular text-[11px] text-slate-200">
                pip install discord.py discord-ext-voice-recv httpx faster-whisper ctranslate2
              </pre>
            </li>
            <li>
              3. Export <code className="font-mono-tabular text-blue-300">DISCORD_BOT_TOKEN</code>{' '}
              and run <code className="font-mono-tabular text-slate-200">discord_voice_listener.py</code>.
              Type <code className="font-mono-tabular text-slate-200">!join</code> inside Discord to
              stream per-speaker SSRC audio directly into SQLite.
            </li>
          </ol>
        </section>

        <section className="space-y-3 rounded-lg border border-white/[0.08] bg-[#111827] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            03. Applio Local Setup (G513QY 6800M)
          </h3>
          <ol className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li>
              1. Clone{' '}
              <a
                href="https://github.com/IAHispano/Applio"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-400 hover:underline"
              >
                github.com/IAHispano/Applio
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>{' '}
              next to your Kestrel folder.
            </li>
            <li>
              2. <strong>Windows 11 (DirectML):</strong> Run Applio&apos;s AMD/DirectML installer so
              RX 6800M RDNA 2 executes FP16 RVC v2 natively without CUDA.
            </li>
            <li>
              3. <strong>Linux (ROCm 6.x):</strong> Export{' '}
              <code className="font-mono-tabular text-blue-300">HSA_OVERRIDE_GFX_VERSION=10.3.0</code>{' '}
              for Navi 22 (<code className="font-mono-tabular">gfx1031</code>) full VRAM throughput.
            </li>
            <li>
              4. Launch with <code className="font-mono-tabular text-slate-200">run_g513qy.bat</code>{' '}
              so Windows pins AI threads to Ryzen 9 5900HX threads 12–15, protecting 1440p 180Hz game
              frame times.
            </li>
          </ol>
        </section>
      </div>

      {/* Live Generated Local Bundle Preview & Download */}
      <section className="rounded-lg border border-white/[0.08] bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              04. Export Hardware-Tuned Local Scripts &amp; Configs
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Generated dynamically from your active G513QY VRAM cap ({config.vramCapGb.toFixed(1)} GB),
              Whisper mode ({config.sttEngine}), and Applio localhost settings.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 hover:bg-white/[0.04]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy File
                </>
              )}
            </button>
            <a
              href={`/api/export/${activeFile}`}
              download={activeFile}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-blue-500"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download {activeFile}
            </a>
          </div>
        </div>

        {/* File Tabs */}
        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Generated configuration files">
          {ALLOWED_EXPORT_FILES.map((file) => {
            const isSelected = activeFile === file;
            return (
              <button
                key={file}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveFile(file)}
                className={`rounded-md border px-3 py-1.5 font-mono-tabular text-xs whitespace-nowrap shrink-0 transition-colors ${
                  isSelected
                    ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                    : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                {file}
              </button>
            );
          })}
        </div>

        <pre
          data-testid="generated-config-preview"
          className="mt-4 max-h-[420px] overflow-auto rounded-md border border-white/[0.07] bg-[#0B0F17] p-4 font-mono-tabular text-xs leading-relaxed text-slate-200"
        >
          <code>{previewContent}</code>
        </pre>
      </section>
    </div>
  );
}
