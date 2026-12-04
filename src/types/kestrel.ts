export type ViewId = 'live' | 'database' | 'hardware' | 'applio' | 'setup';

export type AsianLanguageCode =
  | 'en'
  | 'ja'
  | 'ko'
  | 'zh-CN'
  | 'zh-TW'
  | 'yue'
  | 'vi'
  | 'th'
  | 'id'
  | 'tl'
  | 'ms'
  | 'hi'
  | 'bn'
  | 'ta'
  | 'ur'
  | 'my'
  | 'km'
  | 'lo'
  | 'mn';

export interface LanguageMeta {
  code: AsianLanguageCode;
  label: string;
  nativeName: string;
  region: 'East Asia' | 'Southeast Asia' | 'South Asia' | 'Global';
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'en', label: 'English', nativeName: 'English', region: 'Global' },
  { code: 'ja', label: 'Japanese', nativeName: '日本語', region: 'East Asia' },
  { code: 'ko', label: 'Korean', nativeName: '한국어', region: 'East Asia' },
  { code: 'zh-CN', label: 'Mandarin (Simplified)', nativeName: '简体中文', region: 'East Asia' },
  { code: 'zh-TW', label: 'Mandarin (Traditional)', nativeName: '繁體中文', region: 'East Asia' },
  { code: 'yue', label: 'Cantonese', nativeName: '粵語', region: 'East Asia' },
  { code: 'mn', label: 'Mongolian', nativeName: 'Монгол', region: 'East Asia' },
  { code: 'vi', label: 'Vietnamese', nativeName: 'Tiếng Việt', region: 'Southeast Asia' },
  { code: 'th', label: 'Thai', nativeName: 'ไทย', region: 'Southeast Asia' },
  { code: 'id', label: 'Indonesian', nativeName: 'Bahasa Indonesia', region: 'Southeast Asia' },
  { code: 'tl', label: 'Tagalog / Filipino', nativeName: 'Tagalog', region: 'Southeast Asia' },
  { code: 'ms', label: 'Malay', nativeName: 'Bahasa Melayu', region: 'Southeast Asia' },
  { code: 'my', label: 'Burmese', nativeName: 'မြန်မာဘာသာ', region: 'Southeast Asia' },
  { code: 'km', label: 'Khmer', nativeName: 'ភាសាខ្មែរ', region: 'Southeast Asia' },
  { code: 'lo', label: 'Lao', nativeName: 'ລາວ', region: 'Southeast Asia' },
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी', region: 'South Asia' },
  { code: 'bn', label: 'Bengali', nativeName: 'বাংলা', region: 'South Asia' },
  { code: 'ta', label: 'Tamil', nativeName: 'தமிழ்', region: 'South Asia' },
  { code: 'ur', label: 'Urdu', nativeName: 'اردو', region: 'South Asia' },
];

export type SttEngineMode = 'whisper-local-server' | 'whisper-api' | 'local-faster-whisper';
export type WhisperModelSize = 'large-v3-turbo' | 'large-v3' | 'medium' | 'small';
export type EsportsTitleId = 'valorant' | 'cs2' | 'apex' | 'overwatch2' | 'lol';
export type RuntimeBackend = 'windows-directml' | 'linux-rocm';
export type PreTranslationModelId = 'nllb-200-distilled-600m' | 'm2m100-418m' | 'marian-mt-asia';
export type DevicePlacement = 'gpu-6800m' | 'cpu-5900hx';
export type ApplioPitchExtractor = 'rmvpe' | 'fcpe' | 'crepe-tiny';

export interface HardwareAndPipelineConfig {
  profileName: string;
  discordChannelName: string;
  discordGuildName: string;
  esportsTitle: EsportsTitleId;
  targetRefreshHz: 144 | 165 | 180;
  runtimeBackend: RuntimeBackend;
  sttEngine: SttEngineMode;
  whisperModel: WhisperModelSize;
  whisperPrecision: 'fp16' | 'int8_float16';
  whisperLocalHost: string;
  whisperLocalPort: number;
  chunkWindowSec: number; // 1.5 - 6.0s; higher prioritizes GPU utilization over latency
  beamSize: number; // 1 - 5
  vramCapGb: number; // 4.0 - 10.5 GB cap for AI workloads
  prioritizeGpuUtilization: boolean;
  // Lightweight pre-translation before processing
  preTranslationEnabled: boolean;
  preTranslationModel: PreTranslationModelId;
  preTranslationDevice: DevicePlacement;
  preTranslationTargetLang: AsianLanguageCode;
  // Applio local RVC v2 inference configuration
  applioEnabled: boolean;
  applioLocalHost: string;
  applioLocalPort: number;
  applioPitchExtractor: ApplioPitchExtractor;
  applioModelName: string;
  applioIndexRate: number;
  applioPitchShift: number;
  applioChunkMs: number;
  applioCrossfadeMs: number;
  strictLocalInference: boolean;
}

export interface SpeakerRecord {
  id: string;
  discordId: string;
  displayName: string;
  handle: string;
  primaryLanguage: AsianLanguageCode;
  rvcVoiceModel: string;
  avatarTone: string;
  utteranceCount: number;
  lastActiveAt: string;
}

export interface TranscriptRecord {
  id: number;
  sessionId: string;
  channelName: string;
  speakerId: string;
  speakerName: string;
  speakerHandle: string;
  speakerTone: string;
  sourceLanguage: AsianLanguageCode;
  sourceText: string;
  englishText: string;
  confidence: number;
  durationMs: number;
  latencyMs: number;
  engineUsed: string;
  preTranslated: boolean;
  preTranslatedTargetLang: string | null;
  preTranslatedOutput: string | null;
  vramSnapshotMb: number;
  createdAt: string;
}

export interface ServerCapabilities {
  openaiWhisperConfigured: boolean;
  geminiConfigured: boolean;
  discordTokenConfigured: boolean;
  sqlitePath: string;
}

export interface VramBreakdown {
  esportsGameGb: number;
  desktopAndDiscordGb: number;
  whisperLocalGb: number;
  applioRvcGb: number;
  preTranslatorGb: number;
  totalUsedGb: number;
  aiWorkloadGb: number;
  totalCapacityGb: number;
  freeHeadroomGb: number;
  utilizationPct: number;
  exceedsAiCap: boolean;
  frameTimeRisk: 'Nominal (180Hz Locked)' | 'Tight Headroom' | 'Stutter Risk';
  estimated1PctLowFps: number;
  estimatedGpuBatchEfficiencyPct: number;
  estimatedEndToEndLatencyMs: number;
  cpuThreadsForGame: number;
  cpuThreadsForAudioAi: number;
  cpuAffinityMaskHex: string;
  advisoryNotes: string[];
}
