import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import {
  deleteTranscriptById,
  getDb,
  getSavedConfig,
  insertTranscript,
  listSpeakers,
  queryTranscripts,
  saveHardwareConfig,
  SQLITE_DB_PATH,
  updateSpeakerProfile,
} from './src/server/db.ts';
import {
  getServerCapabilities,
  synthesizePreTranslatedAudio,
  transcribeAudioBuffer,
  translateTextLightweight,
} from './src/server/aiService.ts';
import {
  ALLOWED_EXPORT_FILES,
  generateExportFileContent,
  type ExportableFileName,
} from './src/utils/configGenerator.ts';
import { calculateG513qyTelemetry } from './src/utils/hardwareOptimizer.ts';
import { SUPPORTED_LANGUAGES, type AsianLanguageCode } from './src/types/kestrel.ts';

function parseCliPortAndHost(): { port: number; host: string } {
  const args = process.argv.slice(2);
  let port = 3000;
  let host = '0.0.0.0';

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = parseInt(args[i + 1], 10);
      if (Number.isFinite(parsed) && parsed > 0) port = parsed;
      i++;
    } else if (arg.startsWith('--port=')) {
      const parsed = parseInt(arg.slice('--port='.length), 10);
      if (Number.isFinite(parsed) && parsed > 0) port = parsed;
    } else if (arg === '--host' && args[i + 1]) {
      host = args[i + 1];
      i++;
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length);
    }
  }

  return { port, host };
}

const { port: PORT, host: HOST } = parseCliPortAndHost();
const VALID_LANG_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max audio chunk
  },
});

async function startServer() {
  // Initialize SQLite on boot
  getDb();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // 1. Capabilities & Health
  app.get('/api/health', (_req, res) => {
    const caps = getServerCapabilities();
    res.json({
      ok: true,
      capabilities: {
        ...caps,
        sqlitePath: path.relative(process.cwd(), SQLITE_DB_PATH),
      },
    });
  });

  // 2. Speakers & Identification Roster
  app.get('/api/speakers', (_req, res) => {
    try {
      const speakers = listSpeakers();
      res.json({ speakers });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load speakers' });
    }
  });

  app.patch('/api/speakers/:id', (req, res) => {
    try {
      const speakerId = req.params.id;
      const { displayName, primaryLanguage, rvcVoiceModel } = req.body ?? {};
      if (primaryLanguage && !VALID_LANG_CODES.has(String(primaryLanguage))) {
        res.status(400).json({ error: 'Unsupported language code.' });
        return;
      }
      const updated = updateSpeakerProfile(speakerId, {
        displayName: typeof displayName === 'string' ? displayName : undefined,
        primaryLanguage: primaryLanguage as AsianLanguageCode | undefined,
        rvcVoiceModel: typeof rvcVoiceModel === 'string' ? rvcVoiceModel : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Speaker not found.' });
        return;
      }
      res.json({ speaker: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update speaker' });
    }
  });

  // 3. Searchable Transcript Database
  app.get('/api/transcripts', (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const speakerId = typeof req.query.speakerId === 'string' ? req.query.speakerId : undefined;
      const language = typeof req.query.language === 'string' ? req.query.language : undefined;
      const channel = typeof req.query.channel === 'string' ? req.query.channel : undefined;
      const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 100;

      const transcripts = queryTranscripts({
        q,
        speakerId,
        language,
        channel,
        limit: Number.isFinite(limit) ? limit : 100,
      });
      res.json({ transcripts, total: transcripts.length });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database query failed' });
    }
  });

  app.delete('/api/transcripts/:id', (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid transcript ID.' });
      return;
    }
    const deleted = deleteTranscriptById(id);
    if (!deleted) {
      res.status(404).json({ error: 'Transcript entry not found.' });
      return;
    }
    res.json({ deleted: true, id });
  });

  // 4. Live Audio Upload / Microphone Transcription into English + SQLite Persistence
  app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
    try {
      const config = getSavedConfig();
      const telemetry = calculateG513qyTelemetry(config);
      const speakerId = typeof req.body?.speakerId === 'string' ? req.body.speakerId : 'spk-haruto';
      const channelName =
        typeof req.body?.channelName === 'string' && req.body.channelName.trim()
          ? req.body.channelName.trim().slice(0, 64)
          : config.discordChannelName;
      const preTranslate =
        req.body?.preTranslate === 'true' || req.body?.preTranslate === true || config.preTranslationEnabled;
      const preTargetLang = (
        typeof req.body?.preTargetLang === 'string' && VALID_LANG_CODES.has(req.body.preTargetLang)
          ? req.body.preTargetLang
          : config.preTranslationTargetLang
      ) as AsianLanguageCode;

      if (!req.file || req.file.size === 0) {
        res.status(400).json({ error: 'Audio recording file is required.' });
        return;
      }

      const stt = await transcribeAudioBuffer(
        req.file.buffer,
        req.file.mimetype || 'audio/webm',
        config.sttEngine
      );

      let preTranslatedOutput: string | null = null;
      let audioBase64: string | null = null;
      let audioMimeType: string | null = null;

      if (preTranslate) {
        const preRes =
          preTargetLang === 'en'
            ? { translatedText: stt.englishText }
            : await translateTextLightweight(stt.sourceText, preTargetLang);
        preTranslatedOutput = preRes.translatedText;
        const tts = await synthesizePreTranslatedAudio(preTranslatedOutput, 'Kore').catch(() => null);
        if (tts) {
          audioBase64 = tts.audioBase64;
          audioMimeType = tts.mimeType;
        }
      }

      const saved = insertTranscript({
        sessionId: 'sess-live-current',
        channelName,
        speakerId,
        sourceLanguage: stt.sourceLanguage,
        sourceText: stt.sourceText,
        englishText: stt.englishText,
        confidence: stt.confidence,
        durationMs: Math.max(800, Math.round((req.file.size / 16000) * 1000)),
        latencyMs: stt.latencyMs,
        engineUsed: stt.engineUsed,
        preTranslated: preTranslate,
        preTranslatedTargetLang: preTranslate ? preTargetLang : null,
        preTranslatedOutput,
        vramSnapshotMb: Math.round(telemetry.totalUsedGb * 1024),
      });

      res.status(201).json({
        transcript: saved,
        synthesizedAudio: audioBase64 ? { base64: audioBase64, mimeType: audioMimeType } : null,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Audio transcription failed',
      });
    }
  });

  // 5. Text / Simulated Utterance Ingestion & Lightweight Pre-Translation Pipeline (+ Optional Audio Out for Applio)
  app.post('/api/ingest-utterance', async (req, res) => {
    try {
      const {
        text,
        speakerId = 'spk-haruto',
        channelName,
        sourceLanguageHint,
        preTranslate = true,
        preTargetLang = 'en',
        generateAudio = false,
      } = req.body ?? {};

      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Utterance text is required.' });
        return;
      }
      if (text.trim().length > 1000) {
        res.status(400).json({ error: 'Utterance exceeds 1000 character limit.' });
        return;
      }

      const config = getSavedConfig();
      const telemetry = calculateG513qyTelemetry(config);
      const resolvedTarget = VALID_LANG_CODES.has(String(preTargetLang))
        ? (preTargetLang as AsianLanguageCode)
        : config.preTranslationTargetLang;

      const englishTranslation = await translateTextLightweight(text.trim(), 'en');
      const detectedLang =
        sourceLanguageHint && VALID_LANG_CODES.has(String(sourceLanguageHint))
          ? (sourceLanguageHint as AsianLanguageCode)
          : englishTranslation.detectedLanguage;

      let preTranslatedOutput: string | null = null;
      let audioResult: { audioBase64: string; mimeType: string; latencyMs: number } | null = null;

      if (preTranslate) {
        if (resolvedTarget === 'en') {
          preTranslatedOutput = englishTranslation.translatedText;
        } else {
          const targetRes = await translateTextLightweight(text.trim(), resolvedTarget);
          preTranslatedOutput = targetRes.translatedText;
        }
        if (generateAudio && preTranslatedOutput) {
          audioResult = await synthesizePreTranslatedAudio(preTranslatedOutput, 'Kore').catch(
            () => null
          );
        }
      }

      const saved = insertTranscript({
        sessionId: 'sess-live-current',
        channelName:
          typeof channelName === 'string' && channelName.trim()
            ? channelName.trim().slice(0, 64)
            : config.discordChannelName,
        speakerId: typeof speakerId === 'string' ? speakerId : 'spk-haruto',
        sourceLanguage: detectedLang,
        sourceText: text.trim(),
        englishText: englishTranslation.translatedText,
        confidence: 0.98,
        durationMs: Math.min(8000, Math.max(1200, text.trim().length * 65)),
        latencyMs: englishTranslation.latencyMs,
        engineUsed:
          config.sttEngine === 'whisper-local-server'
            ? 'drajb/whisper-local'
            : config.sttEngine === 'whisper-api'
              ? 'whisper-api-pipeline'
              : 'local-faster-whisper',
        preTranslated: Boolean(preTranslate),
        preTranslatedTargetLang: preTranslate ? resolvedTarget : null,
        preTranslatedOutput,
        vramSnapshotMb: Math.round(telemetry.totalUsedGb * 1024),
      });

      res.status(201).json({
        transcript: saved,
        synthesizedAudio: audioResult
          ? {
              base64: audioResult.audioBase64,
              mimeType: audioResult.mimeType,
              latencyMs: audioResult.latencyMs,
            }
          : null,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to translate and log utterance',
      });
    }
  });

  // 6. Standalone Lightweight Pre-Translation Sandbox (for Applio input preview)
  app.post('/api/pretranslate', async (req, res) => {
    try {
      const { text, targetLanguage = 'en', synthesizeVoice = true } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Input text is required for pre-translation.' });
        return;
      }
      const target = VALID_LANG_CODES.has(String(targetLanguage))
        ? (targetLanguage as AsianLanguageCode)
        : 'en';

      const translated = await translateTextLightweight(text.trim(), target);
      const audio = synthesizeVoice
        ? await synthesizePreTranslatedAudio(translated.translatedText, 'Kore').catch(() => null)
        : null;

      res.json({
        detectedLanguage: translated.detectedLanguage,
        targetLanguage: target,
        translatedText: translated.translatedText,
        translationLatencyMs: translated.latencyMs,
        synthesizedAudio: audio
          ? {
              base64: audio.audioBase64,
              mimeType: audio.mimeType,
              latencyMs: audio.latencyMs,
            }
          : null,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Pre-translation failed',
      });
    }
  });

  // 7. Hardware & Applio Pipeline Config Persistence
  app.get('/api/config', (_req, res) => {
    const config = getSavedConfig();
    const telemetry = calculateG513qyTelemetry(config);
    res.json({ config, telemetry });
  });

  app.put('/api/config', (req, res) => {
    try {
      const updated = saveHardwareConfig(req.body ?? {});
      const telemetry = calculateG513qyTelemetry(updated);
      res.json({ config: updated, telemetry });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save configuration',
      });
    }
  });

  // 8. Export Hardware-Tuned Local Scripts & JSON Configs (Strict Allowlist)
  app.get('/api/export/:filename', (req, res) => {
    const requested = req.params.filename as ExportableFileName;
    if (!ALLOWED_EXPORT_FILES.includes(requested)) {
      res.status(400).json({ error: 'Invalid export filename requested.' });
      return;
    }
    const config = getSavedConfig();
    const { content, contentType } = generateExportFileContent(requested, config);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${requested}"`);
    res.send(content);
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware vs static production dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const cwdDist = path.resolve(process.cwd(), 'dist');
    const exeDist = path.resolve(path.dirname(process.execPath), 'dist');
    const distDir = fs.existsSync(cwdDist) ? cwdDist : exeDist;
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Kestrel Voice server running on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
