import type {
  ApplioPitchExtractor,
  EsportsTitleId,
  HardwareAndPipelineConfig,
  PreTranslationModelId,
  VramBreakdown,
  WhisperModelSize,
} from '../types/kestrel.ts';

export const RX_6800M_VRAM_TOTAL_GB = 12.0;
export const RYZEN_5900HX_THREADS = 16;
export const DESKTOP_DISCORD_OVERHEAD_GB = 0.75;

export const ESPORTS_PROFILES: Record<
  EsportsTitleId,
  {
    name: string;
    vram1440pGb: number;
    base1PctLowFps1440p: number;
    gpuPressureWeight: number;
  }
> = {
  valorant: {
    name: 'Valorant (1440p Competitive)',
    vram1440pGb: 2.6,
    base1PctLowFps1440p: 295,
    gpuPressureWeight: 0.45,
  },
  lol: {
    name: 'League of Legends (1440p)',
    vram1440pGb: 2.2,
    base1PctLowFps1440p: 310,
    gpuPressureWeight: 0.35,
  },
  cs2: {
    name: 'Counter-Strike 2 (1440p Low-Med)',
    vram1440pGb: 4.1,
    base1PctLowFps1440p: 225,
    gpuPressureWeight: 0.72,
  },
  overwatch2: {
    name: 'Overwatch 2 (1440p Competitive)',
    vram1440pGb: 3.5,
    base1PctLowFps1440p: 245,
    gpuPressureWeight: 0.65,
  },
  apex: {
    name: 'Apex Legends (1440p Competitive)',
    vram1440pGb: 4.9,
    base1PctLowFps1440p: 196,
    gpuPressureWeight: 0.85,
  },
};

const WHISPER_VRAM_FP16_GB: Record<WhisperModelSize, number> = {
  'large-v3': 3.15,
  'large-v3-turbo': 1.85,
  medium: 1.55,
  small: 0.65,
};

const APPLIO_VRAM_GB: Record<ApplioPitchExtractor, number> = {
  rmvpe: 2.15,
  fcpe: 1.55,
  'crepe-tiny': 1.25,
};

const PRE_TRANSLATOR_VRAM_GB: Record<PreTranslationModelId, number> = {
  'nllb-200-distilled-600m': 0.85,
  'm2m100-418m': 0.68,
  'marian-mt-asia': 0.42,
};

export const DEFAULT_G513QY_CONFIG: HardwareAndPipelineConfig = {
  profileName: 'Esports 180Hz Balanced',
  discordChannelName: '#ranked-comms-asia',
  discordGuildName: 'APAC Scrim Network',
  esportsTitle: 'valorant',
  targetRefreshHz: 180,
  runtimeBackend: 'windows-directml',
  sttEngine: 'whisper-local-server',
  whisperModel: 'large-v3-turbo',
  whisperPrecision: 'int8_float16',
  whisperLocalHost: '127.0.0.1',
  whisperLocalPort: 7777,
  chunkWindowSec: 3.5,
  beamSize: 3,
  vramCapGb: 6.5,
  prioritizeGpuUtilization: true,
  preTranslationEnabled: true,
  preTranslationModel: 'nllb-200-distilled-600m',
  preTranslationDevice: 'gpu-6800m',
  preTranslationTargetLang: 'en',
  applioEnabled: true,
  applioLocalHost: '127.0.0.1',
  applioLocalPort: 6969,
  applioPitchExtractor: 'fcpe',
  applioModelName: 'kestrel_clean_v2_48k.pth',
  applioIndexRate: 0.45,
  applioPitchShift: 0,
  applioChunkMs: 320,
  applioCrossfadeMs: 60,
  strictLocalInference: true,
};

export const G513QY_PRESETS: Record<string, Partial<HardwareAndPipelineConfig>> = {
  'Esports 180Hz Balanced': {
    profileName: 'Esports 180Hz Balanced',
    sttEngine: 'whisper-local-server',
    whisperModel: 'large-v3-turbo',
    whisperPrecision: 'int8_float16',
    whisperLocalHost: '127.0.0.1',
    whisperLocalPort: 7777,
    chunkWindowSec: 3.5,
    beamSize: 3,
    vramCapGb: 6.5,
    prioritizeGpuUtilization: true,
    preTranslationEnabled: true,
    preTranslationModel: 'nllb-200-distilled-600m',
    preTranslationDevice: 'gpu-6800m',
    applioEnabled: true,
    applioPitchExtractor: 'fcpe',
    applioChunkMs: 320,
    strictLocalInference: true,
  },
  'Max GPU Utilization (High VRAM)': {
    profileName: 'Max GPU Utilization (High VRAM)',
    sttEngine: 'whisper-local-server',
    whisperModel: 'large-v3',
    whisperPrecision: 'fp16',
    whisperLocalHost: '127.0.0.1',
    whisperLocalPort: 7777,
    chunkWindowSec: 5.0,
    beamSize: 5,
    vramCapGb: 8.0,
    prioritizeGpuUtilization: true,
    preTranslationEnabled: true,
    preTranslationModel: 'nllb-200-distilled-600m',
    preTranslationDevice: 'gpu-6800m',
    applioEnabled: true,
    applioPitchExtractor: 'rmvpe',
    applioChunkMs: 480,
    strictLocalInference: true,
  },
  'Hybrid Cloud Whisper + Local Applio': {
    profileName: 'Hybrid Cloud Whisper + Local Applio',
    sttEngine: 'whisper-api',
    whisperModel: 'large-v3-turbo',
    whisperPrecision: 'int8_float16',
    chunkWindowSec: 2.5,
    beamSize: 2,
    vramCapGb: 4.5,
    prioritizeGpuUtilization: true,
    preTranslationEnabled: true,
    preTranslationModel: 'm2m100-418m',
    preTranslationDevice: 'cpu-5900hx',
    applioEnabled: true,
    applioPitchExtractor: 'fcpe',
    applioChunkMs: 280,
    strictLocalInference: false,
  },
  'Privacy Full-Local (Zero Cloud)': {
    profileName: 'Privacy Full-Local (Zero Cloud)',
    sttEngine: 'whisper-local-server',
    whisperModel: 'large-v3-turbo',
    whisperPrecision: 'int8_float16',
    whisperLocalHost: '127.0.0.1',
    whisperLocalPort: 7777,
    chunkWindowSec: 4.0,
    beamSize: 4,
    vramCapGb: 6.5,
    prioritizeGpuUtilization: true,
    preTranslationEnabled: true,
    preTranslationModel: 'nllb-200-distilled-600m',
    preTranslationDevice: 'cpu-5900hx',
    applioEnabled: true,
    applioPitchExtractor: 'fcpe',
    applioChunkMs: 360,
    strictLocalInference: true,
  },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateG513qyTelemetry(config: HardwareAndPipelineConfig): VramBreakdown {
  const game = ESPORTS_PROFILES[config.esportsTitle] ?? ESPORTS_PROFILES.valorant;
  const esportsGameGb = game.vram1440pGb;
  const desktopAndDiscordGb = DESKTOP_DISCORD_OVERHEAD_GB;

  // Local drajb/whisper-local server (faster-whisper CTranslate2) or embedded faster-whisper vs OpenAI Cloud Whisper API
  let whisperLocalGb = 0.12;
  const runsWhisperLocally =
    config.sttEngine === 'whisper-local-server' || config.sttEngine === 'local-faster-whisper';
  if (runsWhisperLocally) {
    const baseWhisper = WHISPER_VRAM_FP16_GB[config.whisperModel] ?? 1.85;
    const precisionFactor = config.whisperPrecision === 'int8_float16' ? 0.68 : 1.0;
    const batchKvBonus = config.prioritizeGpuUtilization ? (config.chunkWindowSec - 1.5) * 0.12 : 0.05;
    const beamBonus = (config.beamSize - 1) * 0.08;
    // drajb/whisper-local --serve adds a modest ~0.16 GB resident HTTP server + buffer footprint
    const serveOverhead = config.sttEngine === 'whisper-local-server' ? 0.16 : 0;
    whisperLocalGb = round2(baseWhisper * precisionFactor + batchKvBonus + beamBonus + serveOverhead);
  }

  // Applio RVC v2 local inference VRAM on RX 6800M
  let applioRvcGb = 0;
  if (config.applioEnabled) {
    const baseApplio = APPLIO_VRAM_GB[config.applioPitchExtractor] ?? 1.55;
    const backendOverhead = config.runtimeBackend === 'windows-directml' ? 0.25 : 0.08;
    const chunkBufferBonus = Math.max(0, (config.applioChunkMs - 200) / 1000) * 0.45;
    applioRvcGb = round2(baseApplio + backendOverhead + chunkBufferBonus);
  }

  // Lightweight Pre-Translation Model (GPU vs 5900HX CPU INT8)
  let preTranslatorGb = 0;
  if (config.preTranslationEnabled && config.preTranslationDevice === 'gpu-6800m') {
    preTranslatorGb = PRE_TRANSLATOR_VRAM_GB[config.preTranslationModel] ?? 0.85;
  }

  const aiWorkloadGb = round2(whisperLocalGb + applioRvcGb + preTranslatorGb);
  const totalUsedGb = round2(esportsGameGb + desktopAndDiscordGb + aiWorkloadGb);
  const freeHeadroomGb = round2(Math.max(0, RX_6800M_VRAM_TOTAL_GB - totalUsedGb));
  const utilizationPct = round2(Math.min(100, (totalUsedGb / RX_6800M_VRAM_TOTAL_GB) * 100));
  const exceedsAiCap = aiWorkloadGb > config.vramCapGb;

  // Estimate GPU batching efficiency (prioritizing GPU utilization over raw latency)
  const chunkNorm = Math.min(1, Math.max(0, (config.chunkWindowSec - 1.5) / 4.5));
  const applioChunkNorm = Math.min(1, Math.max(0, (config.applioChunkMs - 160) / 360));
  const rawEfficiency =
    56 +
    chunkNorm * 24 +
    (config.prioritizeGpuUtilization ? 11 : 0) +
    (config.applioEnabled ? applioChunkNorm * 7 : 4);
  const estimatedGpuBatchEfficiencyPct = Math.min(98, Math.round(rawEfficiency));

  // Estimate end-to-end latency
  const sttComputeMs =
    config.sttEngine === 'whisper-api'
      ? 420
      : config.whisperModel === 'large-v3'
        ? 460 + config.beamSize * 45
        : 270 + config.beamSize * 30;
  const preTransMs = config.preTranslationEnabled
    ? config.preTranslationDevice === 'gpu-6800m'
      ? 85
      : 165
    : 0;
  const applioMs = config.applioEnabled ? config.applioChunkMs + config.applioCrossfadeMs : 0;
  const estimatedEndToEndLatencyMs = Math.round(
    config.chunkWindowSec * 380 + sttComputeMs + preTransMs + applioMs
  );

  // Estimate 1440p 1% low FPS on RX 6800M + Ryzen 9 5900HX
  const vramSpillPenalty = totalUsedGb > 10.8 ? (totalUsedGb - 10.8) * 58 : 0;
  const computeLoadPenalty =
    (runsWhisperLocally ? 13 : 3) +
    (config.applioEnabled ? (config.applioPitchExtractor === 'rmvpe' ? 16 : 10) : 0) +
    (config.preTranslationEnabled && config.preTranslationDevice === 'gpu-6800m' ? 7 : 2);
  const pacingSmoothingBonus = config.prioritizeGpuUtilization ? 6 : 0;
  const estimated1PctLowFps = Math.max(
    85,
    Math.round(
      game.base1PctLowFps1440p -
        computeLoadPenalty * game.gpuPressureWeight -
        vramSpillPenalty +
        pacingSmoothingBonus
    )
  );

  // Frame time risk for 1440p @ targetRefreshHz
  let frameTimeRisk: VramBreakdown['frameTimeRisk'] = 'Nominal (180Hz Locked)';
  if (totalUsedGb > 10.8 || estimated1PctLowFps < config.targetRefreshHz - 5) {
    frameTimeRisk = 'Stutter Risk';
  } else if (totalUsedGb > 9.6 || estimated1PctLowFps < config.targetRefreshHz + 15) {
    frameTimeRisk = 'Tight Headroom';
  }

  const needsCpuPreTrans =
    config.preTranslationEnabled && config.preTranslationDevice === 'cpu-5900hx';
  const cpuThreadsForAudioAi = needsCpuPreTrans ? 4 : 2;
  const cpuThreadsForGame = RYZEN_5900HX_THREADS - cpuThreadsForAudioAi;
  const cpuAffinityMaskHex = needsCpuPreTrans ? '0xF000' : '0xC000';

  const advisoryNotes: string[] = [];
  if (totalUsedGb > 10.8) {
    advisoryNotes.push(
      `Total VRAM (${totalUsedGb} GB) leaves under 1.2 GB free on the RX 6800M 12 GB buffer, risking PCIe swap stutters at 1440p ${config.targetRefreshHz}Hz.`
    );
  } else {
    advisoryNotes.push(
      `RX 6800M retains ${freeHeadroomGb} GB VRAM headroom alongside ${game.name}, protecting 1440p ${config.targetRefreshHz}Hz frame pacing.`
    );
  }

  if (config.sttEngine === 'whisper-local-server') {
    advisoryNotes.push(
      `drajb/whisper-local OpenAI-compatible server active on http://${config.whisperLocalHost}:${config.whisperLocalPort}/v1/audio/transcriptions (100% offline faster-whisper).`
    );
  }

  if (exceedsAiCap) {
    advisoryNotes.push(
      `AI workload (${aiWorkloadGb} GB) exceeds your configured ${config.vramCapGb.toFixed(1)} GB cap. Switch pre-translation to 5900HX CPU INT8 or select Whisper large-v3-turbo.`
    );
  }

  if (config.runtimeBackend === 'linux-rocm') {
    advisoryNotes.push(
      'Linux ROCm detected: exports HSA_OVERRIDE_GFX_VERSION=10.3.0 for Navi 22 (RX 6800M gfx1031) FP16 acceleration.'
    );
  } else {
    advisoryNotes.push(
      'Windows DirectML active: pairs whisper-local --serve and Applio locally on RX 6800M RDNA 2 with zero cloud audio upload.'
    );
  }

  if (config.prioritizeGpuUtilization) {
    advisoryNotes.push(
      `GPU utilization priority enabled (${config.chunkWindowSec.toFixed(1)}s batch window): fewer kernel interruptions keep 1% low FPS steady while boosting Asian-language recognition accuracy.`
    );
  }

  return {
    esportsGameGb,
    desktopAndDiscordGb,
    whisperLocalGb,
    applioRvcGb,
    preTranslatorGb,
    totalUsedGb,
    aiWorkloadGb,
    totalCapacityGb: RX_6800M_VRAM_TOTAL_GB,
    freeHeadroomGb,
    utilizationPct,
    exceedsAiCap,
    frameTimeRisk,
    estimated1PctLowFps,
    estimatedGpuBatchEfficiencyPct,
    estimatedEndToEndLatencyMs,
    cpuThreadsForGame,
    cpuThreadsForAudioAi,
    cpuAffinityMaskHex,
    advisoryNotes,
  };
}
