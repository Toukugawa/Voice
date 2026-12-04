import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Cpu,
  Database,
  Menu,
  Radio,
  Sliders,
  X,
} from 'lucide-react';
import { LiveChannelView } from './components/LiveChannelView';
import { DatabaseArchiveView } from './components/DatabaseArchiveView';
import { HardwareTunerView } from './components/HardwareTunerView';
import { ApplioPipelineView } from './components/ApplioPipelineView';
import { SetupGuideView } from './components/SetupGuideView';
import {
  calculateG513qyTelemetry,
  DEFAULT_G513QY_CONFIG,
} from './utils/hardwareOptimizer';
import type {
  HardwareAndPipelineConfig,
  ServerCapabilities,
  SpeakerRecord,
  TranscriptRecord,
  ViewId,
} from './types/kestrel';

interface NavItem {
  id: ViewId;
  label: string;
  breadcrumb: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'live', label: 'Live Channel', breadcrumb: 'Live Channel', icon: Radio },
  { id: 'database', label: 'Transcript Archive', breadcrumb: 'Transcript Archive', icon: Database },
  { id: 'hardware', label: 'G513QY GPU Tuner', breadcrumb: 'G513QY GPU & VRAM Tuner', icon: Cpu },
  { id: 'applio', label: 'Applio Pipeline', breadcrumb: 'Applio & Pre-Translation', icon: Sliders },
  { id: 'setup', label: 'Whisper Setup Guide', breadcrumb: 'Whisper & Local Setup', icon: BookOpen },
];

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>('live');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isListening, setIsListening] = useState(true);

  const [config, setConfig] = useState<HardwareAndPipelineConfig>(DEFAULT_G513QY_CONFIG);
  const [speakers, setSpeakers] = useState<SpeakerRecord[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptRecord[]>([]);
  const [capabilities, setCapabilities] = useState<ServerCapabilities | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);

  const telemetry = useMemo(() => calculateG513qyTelemetry(config), [config]);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      setInitialLoading(true);
      try {
        const [healthRes, cfgRes, spkRes, trRes] = await Promise.all([
          fetch('/api/health'),
          fetch('/api/config'),
          fetch('/api/speakers'),
          fetch('/api/transcripts?limit=60'),
        ]);
        const [healthJson, cfgJson, spkJson, trJson] = await Promise.all([
          healthRes.json(),
          cfgRes.json(),
          spkRes.json(),
          trRes.json(),
        ]);

        if (!mounted) return;
        if (healthJson.capabilities) setCapabilities(healthJson.capabilities);
        if (cfgJson.config) setConfig(cfgJson.config);
        if (Array.isArray(spkJson.speakers)) setSpeakers(spkJson.speakers);
        if (Array.isArray(trJson.transcripts)) setTranscripts(trJson.transcripts);
      } catch (err) {
        console.error('Failed to bootstrap Kestrel Voice state:', err);
      } finally {
        if (mounted) setInitialLoading(false);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const persistConfigObject = async (nextConfig: HardwareAndPipelineConfig) => {
    const res = await fetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextConfig),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.config) setConfig(data.config);
    }
  };

  const handleImmediateConfigPatch = async (patch: Partial<HardwareAndPipelineConfig>) => {
    const merged = { ...config, ...patch };
    setConfig(merged);
    await persistConfigObject(merged);
  };

  const handleLocalConfigChange = (patch: Partial<HardwareAndPipelineConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handlePersistCurrentConfig = async () => {
    await persistConfigObject(config);
  };

  const handleNewTranscript = (entry: TranscriptRecord) => {
    setTranscripts((prev) => [entry, ...prev]);
    setSpeakers((prev) =>
      prev.map((sp) =>
        sp.id === entry.speakerId
          ? { ...sp, utteranceCount: sp.utteranceCount + 1, lastActiveAt: entry.createdAt }
          : sp
      )
    );
  };

  const handleSpeakerUpdated = (updated: SpeakerRecord) => {
    setSpeakers((prev) => prev.map((sp) => (sp.id === updated.id ? updated : sp)));
  };

  const handleTranscriptDeleted = (id: number) => {
    setTranscripts((prev) => prev.filter((t) => t.id !== id));
  };

  const activeNav = NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-5">
          <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            Kestrel Voice
          </span>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-white/[0.05] hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Primary workspace navigation" className="space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const selected = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => {
                  setActiveView(item.id);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium whitespace-nowrap transition-colors ${
                  selected
                    ? 'bg-blue-500/15 text-blue-200'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Hardware Profile Summary Footer in Sidebar */}
      <div className="border-t border-white/[0.08] p-4 text-xs text-slate-400">
        <div className="font-medium text-slate-200">ROG Strix G513QY</div>
        <div className="mt-1 font-mono-tabular text-[11px] text-slate-400">
          RX 6800M: {telemetry.totalUsedGb.toFixed(1)} / 12.0 GB
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500">
          5900HX · {telemetry.frameTimeRisk}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#0B0F17] text-slate-100">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden w-[248px] shrink-0 border-r border-white/[0.08] bg-[#0E1420] lg:block">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 w-[264px] border-r border-white/[0.08] bg-[#0E1420]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Strict Single-Row Top Bar Contract */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-8 border-b border-white/[0.08] bg-[#0B0F17]/95 px-5 backdrop-blur-xs lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/10 text-slate-300 hover:bg-white/[0.05] lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-500 sm:inline whitespace-nowrap">
                Kestrel Voice
              </span>
              <span className="hidden text-slate-600 sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-sm font-semibold text-slate-100">
                {activeNav.breadcrumb}
              </h1>
            </nav>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsListening((v) => !v)}
              className={`rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isListening
                  ? 'bg-blue-600 text-white hover:bg-blue-500'
                  : 'border border-white/15 bg-[#111827] text-slate-200 hover:bg-white/[0.06]'
              }`}
            >
              {isListening ? 'Stop Listening' : 'Start Listening'}
            </button>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 py-6 lg:px-8">
          {activeView === 'live' && (
            <LiveChannelView
              isListening={isListening}
              onToggleListening={() => setIsListening((v) => !v)}
              config={config}
              telemetry={telemetry}
              speakers={speakers}
              transcripts={transcripts}
              loading={initialLoading}
              onConfigPatch={handleImmediateConfigPatch}
              onNewTranscript={handleNewTranscript}
            />
          )}

          {activeView === 'database' && (
            <DatabaseArchiveView
              speakers={speakers}
              onSpeakerUpdated={handleSpeakerUpdated}
              onTranscriptDeleted={handleTranscriptDeleted}
            />
          )}

          {activeView === 'hardware' && (
            <HardwareTunerView
              config={config}
              telemetry={telemetry}
              onConfigChange={handleLocalConfigChange}
              onPersistConfig={handlePersistCurrentConfig}
            />
          )}

          {activeView === 'applio' && (
            <ApplioPipelineView
              config={config}
              telemetry={telemetry}
              onConfigChange={handleLocalConfigChange}
              onPersistConfig={handlePersistCurrentConfig}
            />
          )}

          {activeView === 'setup' && (
            <SetupGuideView config={config} capabilities={capabilities} />
          )}
        </main>
      </div>
    </div>
  );
}
