import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Languages,
  Mic,
  MicOff,
  Play,
  Send,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type AsianLanguageCode,
  type HardwareAndPipelineConfig,
  type SpeakerRecord,
  type TranscriptRecord,
  type VramBreakdown,
} from '../types/kestrel';

interface LiveChannelViewProps {
  isListening: boolean;
  onToggleListening: () => void;
  config: HardwareAndPipelineConfig;
  telemetry: VramBreakdown;
  speakers: SpeakerRecord[];
  transcripts: TranscriptRecord[];
  loading: boolean;
  onConfigPatch: (patch: Partial<HardwareAndPipelineConfig>) => Promise<void>;
  onNewTranscript: (entry: TranscriptRecord) => void;
}

const DISCORD_CHANNELS = [
  '#ranked-comms-asia',
  '#scrim-room-kr-jp',
  '#casual-lobby-sea',
  '#tournament-stage-a',
];

const QUICK_ASIAN_SAMPLES: Array<{
  label: string;
  lang: AsianLanguageCode;
  speakerId: string;
  text: string;
}> = [
  {
    label: 'Japanese Callout',
    lang: 'ja',
    speakerId: 'spk-haruto',
    text: '裏取り警戒して！ミッドのドア閉めたからAメインから挟もう。',
  },
  {
    label: 'Korean Callout',
    lang: 'ko',
    speakerId: 'spk-minji',
    text: 'B 사이트 두 명 들어왔어요. 연막 빠지면 바로 리테이크 들어가죠.',
  },
  {
    label: 'Mandarin Callout',
    lang: 'zh-CN',
    speakerId: 'spk-weilin',
    text: '我这里有大招，等我放技能把他们逼出掩体你们再拉枪。',
  },
  {
    label: 'Vietnamese Callout',
    lang: 'vi',
    speakerId: 'spk-minh',
    text: 'Cẩn thận góc trái nhé, đối thủ vừa ném bom mù ra ngoài cửa.',
  },
];

function getLanguageLabel(code: string): string {
  const found = SUPPORTED_LANGUAGES.find((l) => l.code === code);
  return found ? `${found.label} (${found.code})` : code;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function formatTime(isoOrSqlite: string): string {
  const normalized = isoOrSqlite.includes('T') ? isoOrSqlite : `${isoOrSqlite.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoOrSqlite;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function LiveChannelView({
  isListening,
  onToggleListening,
  config,
  telemetry,
  speakers,
  transcripts,
  loading,
  onConfigPatch,
  onNewTranscript,
}: LiveChannelViewProps) {
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(
    speakers[0]?.id ?? 'spk-haruto'
  );
  const [utteranceInput, setUtteranceInput] = useState('');
  const [generateAudioOut, setGenerateAudioOut] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [lastAudioUrl, setLastAudioUrl] = useState<string | null>(null);
  const [lastAudioTranscriptId, setLastAudioTranscriptId] = useState<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (speakers.length > 0 && !speakers.some((s) => s.id === selectedSpeakerId)) {
      setSelectedSpeakerId(speakers[0].id);
    }
  }, [speakers, selectedSpeakerId]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => undefined);
    };
  }, []);

  const drawFlatIdleWave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();
  };

  useEffect(() => {
    if (!isRecordingMic) {
      drawFlatIdleWave();
    }
  }, [isRecordingMic]);

  const startMicRecording = async () => {
    setErrorMsg(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Browser microphone capture is unavailable in this context. Upload an audio clip or use the multilingual voice input below.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
        if (audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => undefined);
          audioCtxRef.current = null;
        }
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size > 0) {
          await uploadAudioBlob(blob, 'mic_capture.webm');
        }
      };

      // Live Web Audio waveform visualization
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const renderWave = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        analyser.getByteTimeDomainData(dataArray);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#3B82F6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const sliceWidth = canvas.width / bufferLength;
        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0;
          const y = (v * canvas.height) / 2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.stroke();
        animFrameRef.current = requestAnimationFrame(renderWave);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingMic(true);
      renderWave();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Microphone permission denied or unavailable: ${err.message}`
          : 'Unable to access microphone.'
      );
    }
  };

  const stopMicRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingMic(false);
  };

  const uploadAudioBlob = async (blob: Blob, filename: string) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('audio', blob, filename);
      formData.append('speakerId', selectedSpeakerId);
      formData.append('channelName', config.discordChannelName);
      formData.append('preTranslate', String(config.preTranslationEnabled));
      formData.append('preTargetLang', config.preTranslationTargetLang);

      const res = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Transcription request failed.');
      }
      onNewTranscript(data.transcript);
      if (data.synthesizedAudio?.base64) {
        const dataUrl = `data:${data.synthesizedAudio.mimeType};base64,${data.synthesizedAudio.base64}`;
        setLastAudioUrl(dataUrl);
        setLastAudioTranscriptId(data.transcript.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to transcribe audio.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadAudioBlob(file, file.name);
    e.target.value = '';
  };

  const handleUtteranceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!utteranceInput.trim()) {
      setErrorMsg('Enter a voice line or click a sample callout before processing.');
      return;
    }
    await submitTextUtterance(utteranceInput.trim(), selectedSpeakerId);
  };

  const submitTextUtterance = async (
    text: string,
    speakerId: string,
    sourceLanguageHint?: AsianLanguageCode
  ) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/ingest-utterance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          speakerId,
          channelName: config.discordChannelName,
          sourceLanguageHint,
          preTranslate: config.preTranslationEnabled,
          preTargetLang: config.preTranslationTargetLang,
          generateAudio: config.preTranslationEnabled && generateAudioOut,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Translation pipeline error.');
      }
      onNewTranscript(data.transcript);
      setUtteranceInput('');
      if (data.synthesizedAudio?.base64) {
        const dataUrl = `data:${data.synthesizedAudio.mimeType};base64,${data.synthesizedAudio.base64}`;
        setLastAudioUrl(dataUrl);
        setLastAudioTranscriptId(data.transcript.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process utterance.');
    } finally {
      setSubmitting(false);
    }
  };

  const playSynthesizedAudio = (url: string) => {
    const audio = new Audio(url);
    audio.play().catch(() => undefined);
  };

  const channelTranscripts = transcripts.filter(
    (t) => config.discordChannelName === 'all' || t.channelName === config.discordChannelName
  );
  const displayTranscripts = channelTranscripts.length > 0 ? channelTranscripts : transcripts;

  return (
    <div className="space-y-6">
      {/* Compact Session Controls Strip */}
      <section className="grid grid-cols-1 gap-4 rounded-lg border border-white/[0.08] bg-[#111827] p-5 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <label
            htmlFor="live-channel-select"
            className="mb-1.5 block text-xs font-medium text-slate-400"
          >
            Discord Voice Channel
          </label>
          <select
            id="live-channel-select"
            value={config.discordChannelName}
            onChange={(e) => onConfigPatch({ discordChannelName: e.target.value })}
            className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            {DISCORD_CHANNELS.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="live-engine-select"
            className="mb-1.5 block text-xs font-medium text-slate-400"
          >
            Speech-to-Text Engine
          </label>
          <select
            id="live-engine-select"
            value={config.sttEngine}
            onChange={(e) =>
              onConfigPatch({
                sttEngine: e.target.value as HardwareAndPipelineConfig['sttEngine'],
              })
            }
            className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value="whisper-local-server">
              drajb/whisper-local ({config.whisperLocalHost}:{config.whisperLocalPort})
            </option>
            <option value="whisper-api">OpenAI Whisper API (whisper-1)</option>
            <option value="local-faster-whisper">Embedded faster-whisper (6800M)</option>
          </select>
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="live-speaker-select"
            className="mb-1.5 block text-xs font-medium text-slate-400"
          >
            Active Speaker Identity
          </label>
          <select
            id="live-speaker-select"
            value={selectedSpeakerId}
            onChange={(e) => setSelectedSpeakerId(e.target.value)}
            className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            {speakers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.displayName} (@{s.handle})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col justify-between lg:col-span-3">
          <span className="mb-1.5 block text-xs font-medium text-slate-400">
            Input Audio Pre-Translation
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={config.preTranslationEnabled}
              aria-label="Toggle lightweight input audio pre-translation"
              onClick={() =>
                onConfigPatch({ preTranslationEnabled: !config.preTranslationEnabled })
              }
              className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                config.preTranslationEnabled
                  ? 'border-blue-500/60 bg-blue-500/15 text-blue-200'
                  : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              {config.preTranslationEnabled ? 'Enabled' : 'Disabled'}
            </button>
            <select
              aria-label="Pre-translation target language"
              disabled={!config.preTranslationEnabled}
              value={config.preTranslationTargetLang}
              onChange={(e) =>
                onConfigPatch({
                  preTranslationTargetLang: e.target.value as AsianLanguageCode,
                })
              }
              className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 disabled:opacity-45 focus:border-blue-500 focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  To {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Main Split: Live Audio Capture + Live Speaker-Identified Transcript Feed */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Live Voice Capture & Multilingual Ingestion */}
        <section className="flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#111827] p-5 xl:col-span-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Live Audio Input &amp; Pre-Translation
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Capture microphone audio, upload a Discord voice clip, or test Asian-to-English logging.
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-slate-400 whitespace-nowrap shrink-0">
                {config.chunkWindowSec.toFixed(1)}s batch
              </span>
            </div>

            {/* Waveform + Record / Upload */}
            <div className="space-y-3">
              <canvas
                ref={canvasRef}
                width={420}
                height={56}
                data-testid="live-audio-waveform"
                className="h-14 w-full rounded-md border border-white/[0.07] bg-[#0B0F17]"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                {!isRecordingMic ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={startMicRecording}
                    className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-500 disabled:opacity-50"
                  >
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    Record Microphone
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopMicRecording}
                    className="inline-flex items-center gap-2 rounded-md bg-red-600 px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-red-500"
                  >
                    <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Stop &amp; Transcribe
                  </button>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-[#0B0F17] px-3.5 py-2 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors hover:bg-white/[0.04] disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload Audio Clip
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  aria-label="Upload audio clip for transcription"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>

            {/* Direct Multilingual Voice Line / Pre-Translation Test */}
            <form onSubmit={handleUtteranceSubmit} className="space-y-3 border-t border-white/[0.07] pt-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="utterance-input"
                  className="text-xs font-medium text-slate-300"
                >
                  Test Multilingual Voice Utterance (All Asian Languages)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={generateAudioOut}
                    onChange={(e) => setGenerateAudioOut(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-white/20 bg-[#0B0F17] accent-blue-600"
                  />
                  Synthesize translated voice
                </label>
              </div>
              <textarea
                id="utterance-input"
                rows={3}
                value={utteranceInput}
                onChange={(e) => setUtteranceInput(e.target.value)}
                placeholder="Type or paste Japanese, Korean, Mandarin, Vietnamese, Thai, Tagalog, or Hindi speech..."
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0 transition-colors hover:bg-white disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {submitting ? 'Translating & Logging...' : 'Translate & Log to DB'}
                </button>
                {lastAudioUrl && (
                  <button
                    type="button"
                    onClick={() => playSynthesizedAudio(lastAudioUrl)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Play Pre-Translated Audio
                  </button>
                )}
              </div>
            </form>

            {/* Quick Asian Language Callout Buttons */}
            <div className="space-y-2 border-t border-white/[0.07] pt-4">
              <span className="block text-xs text-slate-400">
                Quick Asian Callout Samples (clicks run live translation &amp; save to SQLite)
              </span>
              <div className="flex flex-wrap gap-2">
                {QUICK_ASIAN_SAMPLES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setSelectedSpeakerId(sample.speakerId);
                      submitTextUtterance(sample.text, sample.speakerId, sample.lang);
                    }}
                    className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-300 whitespace-nowrap shrink-0 transition-colors hover:border-blue-500/40 hover:text-white disabled:opacity-50"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-md border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-200"
              >
                {errorMsg}
              </div>
            )}
          </div>

          {/* G513QY Inline Summary */}
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-4 text-xs text-slate-400">
            <span className="font-mono-tabular whitespace-nowrap">
              RX 6800M · {telemetry.totalUsedGb.toFixed(2)} / 12 GB
            </span>
            <span
              className={`font-medium whitespace-nowrap ${
                telemetry.frameTimeRisk === 'Stutter Risk'
                  ? 'text-red-400'
                  : telemetry.frameTimeRisk === 'Tight Headroom'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {telemetry.frameTimeRisk} · {telemetry.estimated1PctLowFps} FPS
            </span>
          </div>
        </section>

        {/* Right: Live Transcript Feed */}
        <section className="flex flex-col rounded-lg border border-white/[0.08] bg-[#111827] xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Live English Transcript Stream
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {config.discordChannelName} · {displayTranscripts.length} logged utterances ·{' '}
                {isListening ? 'Channel monitor active' : 'Standby (click Start Listening in top bar)'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleListening}
              className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isListening
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
              }`}
            >
              <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
              {isListening ? 'Listening Live' : 'Paused'}
            </button>
          </div>

          <div
            data-testid="live-transcript-feed"
            className="max-h-[620px] divide-y divide-white/[0.06] overflow-y-auto px-5"
          >
            {loading ? (
              <div className="space-y-4 py-6">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="h-20 animate-pulse rounded bg-white/[0.04]" />
                ))}
              </div>
            ) : displayTranscripts.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-slate-300">No transcripts in this channel yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Record microphone audio or click a multilingual callout sample on the left to log your first utterance.
                </p>
              </div>
            ) : (
              displayTranscripts.map((entry) => (
                <article key={entry.id} className="py-4">
                  <div className="flex items-start gap-3.5">
                    <div
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-semibold text-white"
                      style={{ backgroundColor: entry.speakerTone || '#3B82F6' }}
                      aria-hidden="true"
                    >
                      {getInitials(entry.speakerName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-100">{entry.speakerName}</span>
                          <span className="text-slate-500">@{entry.speakerHandle}</span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-slate-400">
                            {getLanguageLabel(entry.sourceLanguage)}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="font-mono-tabular text-slate-500">
                            {entry.latencyMs} ms
                          </span>
                        </div>
                        <time className="font-mono-tabular text-xs text-slate-500">
                          {formatTime(entry.createdAt)}
                        </time>
                      </div>

                      <p className="mt-1.5 text-sm leading-relaxed text-slate-100">
                        {entry.englishText}
                      </p>

                      {entry.sourceLanguage !== 'en' && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          Original ({entry.sourceLanguage}): {entry.sourceText}
                        </p>
                      )}

                      {entry.preTranslated && entry.preTranslatedOutput && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] pt-2 text-xs text-slate-400">
                          <span>
                            Pre-translated ({entry.preTranslatedTargetLang ?? 'en'} for Applio):{' '}
                            <span className="text-slate-300">{entry.preTranslatedOutput}</span>
                          </span>
                          {lastAudioUrl && lastAudioTranscriptId === entry.id && (
                            <button
                              type="button"
                              onClick={() => playSynthesizedAudio(lastAudioUrl)}
                              className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                            >
                              <Play className="h-3 w-3" aria-hidden="true" />
                              Play WAV
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
