import React, { useEffect, useState } from 'react';
import { Download, Search, Trash2, Check } from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type AsianLanguageCode,
  type SpeakerRecord,
  type TranscriptRecord,
} from '../types/kestrel';

interface DatabaseArchiveViewProps {
  speakers: SpeakerRecord[];
  onSpeakerUpdated: (speaker: SpeakerRecord) => void;
  onTranscriptDeleted: (id: number) => void;
}

const APPLIO_MODEL_PRESETS = [
  'kestrel_clean_v2_48k.pth',
  'jp_caster_v2_48k.pth',
  'kr_clean_studio_48k.pth',
  'sea_neutral_v2_48k.pth',
  'en_broadcast_v2_48k.pth',
];

function formatTimestamp(raw: string): string {
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function DatabaseArchiveView({
  speakers,
  onSpeakerUpdated,
  onTranscriptDeleted,
}: DatabaseArchiveViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [rows, setRows] = useState<TranscriptRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingModels, setEditingModels] = useState<Record<string, string>>({});
  const [editingLangs, setEditingLangs] = useState<Record<string, AsianLanguageCode>>({});
  const [savedSpeakerId, setSavedSpeakerId] = useState<string | null>(null);

  useEffect(() => {
    const modelMap: Record<string, string> = {};
    const langMap: Record<string, AsianLanguageCode> = {};
    for (const sp of speakers) {
      modelMap[sp.id] = sp.rvcVoiceModel;
      langMap[sp.id] = sp.primaryLanguage;
    }
    setEditingModels(modelMap);
    setEditingLangs(langMap);
  }, [speakers]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (speakerFilter !== 'all') params.set('speakerId', speakerFilter);
        if (languageFilter !== 'all') params.set('language', languageFilter);
        const res = await fetch(`/api/transcripts?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to query transcripts');
        if (active) setRows(data.transcripts ?? []);
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Query error');
      } finally {
        if (active) setLoading(false);
      }
    }, 140);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, speakerFilter, languageFilter]);

  const handleDelete = async (id: number) => {
    try {
      const res = await fetch(`/api/transcripts/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setRows((prev) => prev.filter((r) => r.id !== id));
      onTranscriptDeleted(id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete entry.');
    }
  };

  const handleSaveSpeaker = async (speakerId: string) => {
    try {
      const res = await fetch(`/api/speakers/${speakerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          primaryLanguage: editingLangs[speakerId],
          rvcVoiceModel: editingModels[speakerId],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save speaker');
      onSpeakerUpdated(data.speaker);
      setSavedSpeakerId(speakerId);
      setTimeout(() => setSavedSpeakerId((cur) => (cur === speakerId ? null : cur)), 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update speaker profile.');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'id',
      'created_at',
      'channel',
      'speaker_name',
      'speaker_handle',
      'source_language',
      'source_text',
      'english_text',
      'engine_used',
      'latency_ms',
    ];
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.id,
          r.createdAt,
          r.channelName,
          r.speakerName,
          r.speakerHandle,
          r.sourceLanguage,
          r.sourceText,
          r.englishText,
          r.engineUsed,
          r.latencyMs,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kestrel_voice_transcripts.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Search & Filter Bar */}
      <section className="rounded-lg border border-white/[0.08] bg-[#111827] p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-[240px] flex-1">
            <label
              htmlFor="archive-search-input"
              className="mb-1.5 block text-xs font-medium text-slate-400"
            >
              Search Transcripts (English or Native Asian Script)
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="archive-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search callouts, kanji, hangul, hanzi, speaker names..."
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] py-2 pr-3 pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="w-48">
            <label
              htmlFor="archive-speaker-filter"
              className="mb-1.5 block text-xs font-medium text-slate-400"
            >
              Speaker
            </label>
            <select
              id="archive-speaker-filter"
              value={speakerFilter}
              onChange={(e) => setSpeakerFilter(e.target.value)}
              className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Speakers</option>
              {speakers.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.displayName}
                </option>
              ))}
            </select>
          </div>

          <div className="w-48">
            <label
              htmlFor="archive-language-filter"
              className="mb-1.5 block text-xs font-medium text-slate-400"
            >
              Source Language
            </label>
            <select
              id="archive-language-filter"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Languages (Asian + EN)</option>
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} ({l.code})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-[#0B0F17] px-4 py-2 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors hover:bg-white/[0.04] disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>

        {errorMsg && (
          <p role="alert" className="mt-3 text-xs text-red-400">
            {errorMsg}
          </p>
        )}

        {/* Results Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
                <th className="py-2.5 pr-4">Timestamp</th>
                <th className="py-2.5 pr-4">Speaker</th>
                <th className="py-2.5 pr-4">Lang</th>
                <th className="py-2.5 pr-4">English Output &amp; Source Script</th>
                <th className="py-2.5 pr-4 text-right">Latency</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    Querying local SQLite database...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center">
                    <p className="text-sm font-medium text-slate-300">No matching transcript logs</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Clear your search filters or capture a new voice line from Live Channel.
                    </p>
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 align-top font-mono-tabular text-xs text-slate-400 whitespace-nowrap">
                      {formatTimestamp(row.createdAt)}
                      <div className="mt-0.5 text-[11px] text-slate-500">{row.channelName}</div>
                    </td>
                    <td className="py-3 pr-4 align-top whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-100">{row.speakerName}</div>
                      <div className="text-[11px] text-slate-500">@{row.speakerHandle}</div>
                    </td>
                    <td className="py-3 pr-4 align-top font-mono-tabular text-xs text-slate-300 whitespace-nowrap">
                      {row.sourceLanguage}
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <div className="text-sm text-slate-100">{row.englishText}</div>
                      {row.sourceLanguage !== 'en' && (
                        <div className="mt-1 text-xs text-slate-400">{row.sourceText}</div>
                      )}
                    </td>
                    <td className="py-3 pr-4 align-top text-right font-mono-tabular text-xs text-slate-400 whitespace-nowrap">
                      {row.latencyMs} ms
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {Math.round(row.confidence * 100)}% conf
                      </div>
                    </td>
                    <td className="py-3 align-top text-right">
                      <button
                        type="button"
                        aria-label={`Delete transcript entry #${row.id}`}
                        onClick={() => handleDelete(row.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-500/10 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Speaker Identification Roster & Applio RVC Mapping */}
      <section className="rounded-lg border border-white/[0.08] bg-[#111827] p-5">
        <div className="border-b border-white/[0.08] pb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Speaker Identification &amp; Applio Voice Model Mapping
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Map Discord SSRC user IDs to primary Asian language hints and local Applio RVC v2 models.
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
                <th className="py-2.5 pr-4">Speaker</th>
                <th className="py-2.5 pr-4">Discord User ID</th>
                <th className="py-2.5 pr-4">Primary Language</th>
                <th className="py-2.5 pr-4">Applio Local Model (.pth)</th>
                <th className="py-2.5 pr-4 text-right">Logged</th>
                <th className="py-2.5 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {speakers.map((sp) => (
                <tr key={sp.id}>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <div className="text-xs font-medium text-slate-100">{sp.displayName}</div>
                    <div className="text-[11px] text-slate-500">@{sp.handle}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-xs text-slate-400 whitespace-nowrap">
                    {sp.discordId}
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      aria-label={`Primary language for ${sp.displayName}`}
                      value={editingLangs[sp.id] ?? sp.primaryLanguage}
                      onChange={(e) =>
                        setEditingLangs((prev) => ({
                          ...prev,
                          [sp.id]: e.target.value as AsianLanguageCode,
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      aria-label={`Applio model for ${sp.displayName}`}
                      value={editingModels[sp.id] ?? sp.rvcVoiceModel}
                      onChange={(e) =>
                        setEditingModels((prev) => ({
                          ...prev,
                          [sp.id]: e.target.value,
                        }))
                      }
                      className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono-tabular text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                    >
                      {APPLIO_MODEL_PRESETS.map((model) => (
                        <option key={model} value={model}>
                          {model}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 pr-4 text-right font-mono-tabular text-xs text-slate-400">
                    {sp.utteranceCount}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSaveSpeaker(sp.id)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors hover:border-blue-500/50 hover:text-white"
                    >
                      {savedSpeakerId === sp.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          Saved
                        </>
                      ) : (
                        `Update ${sp.displayName.split(' ')[0]}`
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
