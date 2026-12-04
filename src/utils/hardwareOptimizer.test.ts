import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateG513qyTelemetry,
  DEFAULT_G513QY_CONFIG,
  G513QY_PRESETS,
  RX_6800M_VRAM_TOTAL_GB,
} from './hardwareOptimizer';
import {
  generateApplioLocalConfigJson,
  generateDiscordListenerPython,
  generateG513qyTuningJson,
  generateRunLauncherScript,
  generateWhisperLocalYaml,
} from './configGenerator';

test('G513QY balanced preset with drajb/whisper-local maintains 1440p 180Hz VRAM headroom on RX 6800M 12GB', () => {
  const telemetry = calculateG513qyTelemetry(DEFAULT_G513QY_CONFIG);
  assert.equal(telemetry.totalCapacityGb, RX_6800M_VRAM_TOTAL_GB);
  assert.ok(telemetry.totalUsedGb < 9.5, `Expected < 9.5GB used, got ${telemetry.totalUsedGb}`);
  assert.equal(telemetry.frameTimeRisk, 'Nominal (180Hz Locked)');
  assert.ok(telemetry.estimated1PctLowFps >= 180);
  assert.equal(telemetry.cpuThreadsForGame + telemetry.cpuThreadsForAudioAi, 16);
});

test('Max GPU utilization preset uses more VRAM and achieves higher GPU batch efficiency than low-chunk mode', () => {
  const maxGpuConfig = {
    ...DEFAULT_G513QY_CONFIG,
    ...G513QY_PRESETS['Max GPU Utilization (High VRAM)'],
  };
  const lowLatencyConfig = {
    ...DEFAULT_G513QY_CONFIG,
    sttEngine: 'whisper-api' as const,
    chunkWindowSec: 1.5,
    prioritizeGpuUtilization: false,
    applioChunkMs: 160,
  };

  const maxStats = calculateG513qyTelemetry(maxGpuConfig);
  const lowStats = calculateG513qyTelemetry(lowLatencyConfig);

  assert.ok(maxStats.aiWorkloadGb > lowStats.aiWorkloadGb);
  assert.ok(maxStats.estimatedGpuBatchEfficiencyPct > lowStats.estimatedGpuBatchEfficiencyPct);
  assert.ok(maxStats.estimatedEndToEndLatencyMs > lowStats.estimatedEndToEndLatencyMs);
});

test('Heavy Esports title + full local Whisper large-v3 + Applio RMVPE flags Tight Headroom or Stutter Risk accurately', () => {
  const heavyConfig = {
    ...DEFAULT_G513QY_CONFIG,
    esportsTitle: 'apex' as const,
    sttEngine: 'whisper-local-server' as const,
    whisperModel: 'large-v3' as const,
    whisperPrecision: 'fp16' as const,
    applioEnabled: true,
    applioPitchExtractor: 'rmvpe' as const,
    preTranslationEnabled: true,
    preTranslationDevice: 'gpu-6800m' as const,
    vramCapGb: 5.0,
  };
  const telemetry = calculateG513qyTelemetry(heavyConfig);
  assert.equal(telemetry.exceedsAiCap, true);
  assert.notEqual(telemetry.frameTimeRisk, 'Nominal (180Hz Locked)');
});

test('CPU offloading pre-translation shifts Ryzen 9 5900HX affinity mask to 0xF000 and frees GPU VRAM', () => {
  const gpuPreTrans = calculateG513qyTelemetry({
    ...DEFAULT_G513QY_CONFIG,
    preTranslationEnabled: true,
    preTranslationDevice: 'gpu-6800m',
  });
  const cpuPreTrans = calculateG513qyTelemetry({
    ...DEFAULT_G513QY_CONFIG,
    preTranslationEnabled: true,
    preTranslationDevice: 'cpu-5900hx',
  });

  assert.equal(cpuPreTrans.preTranslatorGb, 0);
  assert.ok(cpuPreTrans.totalUsedGb < gpuPreTrans.totalUsedGb);
  assert.equal(cpuPreTrans.cpuAffinityMaskHex, '0xF000');
  assert.equal(gpuPreTrans.cpuAffinityMaskHex, '0xC000');
});

test('Export config generators enforce localhost privacy for both Applio and drajb/whisper-local with ROCm override', () => {
  const rocmConfig = {
    ...DEFAULT_G513QY_CONFIG,
    runtimeBackend: 'linux-rocm' as const,
    sttEngine: 'whisper-local-server' as const,
    whisperLocalHost: '10.0.0.42', // untrusted host must sanitize to 127.0.0.1
    whisperLocalPort: 7777,
    applioLocalHost: '192.168.1.99', // untrusted host must sanitize to 127.0.0.1
  };
  const applioJson = JSON.parse(generateApplioLocalConfigJson(rocmConfig));
  assert.equal(applioJson.local_inference_server.host, '127.0.0.1');
  assert.equal(applioJson.repository, 'https://github.com/IAHispano/Applio');

  const tuningJson = JSON.parse(generateG513qyTuningJson(rocmConfig));
  assert.equal(tuningJson.runtime.rocm_gfx_override, '10.3.0');
  assert.equal(
    tuningJson.whisper.whisper_local_endpoint,
    'http://127.0.0.1:7777/v1/audio/transcriptions'
  );

  const yamlConfig = generateWhisperLocalYaml(rocmConfig);
  assert.ok(yamlConfig.includes('https://github.com/drajb/whisper-local'));
  assert.ok(yamlConfig.includes('host: 127.0.0.1'));
  assert.ok(yamlConfig.includes('port: 7777'));

  const script = generateRunLauncherScript(rocmConfig);
  assert.ok(script.includes('HSA_OVERRIDE_GFX_VERSION=10.3.0'));
  assert.ok(script.includes('whisper-local --serve --serve-port 7777'));

  const pyScript = generateDiscordListenerPython(rocmConfig);
  assert.ok(pyScript.includes('http://127.0.0.1:7777/v1/audio/transcriptions'));
  assert.ok(pyScript.includes('http://127.0.0.1:6969/api/rvc/convert'));
});
