import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AsianLanguageCode,
  HardwareAndPipelineConfig,
  SpeakerRecord,
  TranscriptRecord,
} from '../types/kestrel.ts';
import { DEFAULT_G513QY_CONFIG } from '../utils/hardwareOptimizer.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export let SQLITE_DB_PATH = path.join(DATA_DIR, 'kestrel.db');

let dbInstance: Database.Database | null = null;

function initSchema(db: Database.Database): void {
  db.pragma('busy_timeout = 5000');
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS speakers (
      id TEXT PRIMARY KEY,
      discord_id TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      handle TEXT NOT NULL,
      primary_language TEXT NOT NULL DEFAULT 'en',
      rvc_voice_model TEXT NOT NULL DEFAULT 'kestrel_clean_v2_48k.pth',
      avatar_tone TEXT NOT NULL DEFAULT '#3B82F6',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transcripts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      channel_name TEXT NOT NULL,
      speaker_id TEXT NOT NULL,
      source_language TEXT NOT NULL,
      source_text TEXT NOT NULL,
      english_text TEXT NOT NULL,
      confidence REAL NOT NULL DEFAULT 0.96,
      duration_ms INTEGER NOT NULL DEFAULT 2400,
      latency_ms INTEGER NOT NULL DEFAULT 620,
      engine_used TEXT NOT NULL DEFAULT 'whisper-api',
      pre_translated INTEGER NOT NULL DEFAULT 0,
      pre_translated_target_lang TEXT,
      pre_translated_output TEXT,
      vram_snapshot_mb INTEGER NOT NULL DEFAULT 5840,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (speaker_id) REFERENCES speakers(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_transcripts_created ON transcripts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_transcripts_speaker ON transcripts(speaker_id);
    CREATE INDEX IF NOT EXISTS idx_transcripts_lang ON transcripts(source_language);
    CREATE INDEX IF NOT EXISTS idx_transcripts_channel ON transcripts(channel_name);

    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seedInitialData(db: Database.Database): void {
  const speakerCountRow = db.prepare('SELECT COUNT(*) as cnt FROM speakers').get() as { cnt: number };
  if (speakerCountRow.cnt > 0) {
    return;
  }

  const seedSpeakers = [
    {
      id: 'spk-haruto',
      discordId: '892410331940225024',
      displayName: 'Haruto Sato',
      handle: 'haruto_jp',
      primaryLanguage: 'ja',
      rvcVoiceModel: 'jp_caster_v2_48k.pth',
      avatarTone: '#3B82F6',
    },
    {
      id: 'spk-minji',
      discordId: '741908220144981102',
      displayName: 'Minji Park',
      handle: 'minji_kr',
      primaryLanguage: 'ko',
      rvcVoiceModel: 'kr_clean_studio_48k.pth',
      avatarTone: '#0EA5E9',
    },
    {
      id: 'spk-weilin',
      discordId: '630112948571203584',
      displayName: 'Wei-Lin Chen',
      handle: 'weilin_tw',
      primaryLanguage: 'zh-TW',
      rvcVoiceModel: 'kestrel_clean_v2_48k.pth',
      avatarTone: '#10B981',
    },
    {
      id: 'spk-minh',
      discordId: '519882710394812416',
      displayName: 'Minh Nguyen',
      handle: 'minh_vn',
      primaryLanguage: 'vi',
      rvcVoiceModel: 'sea_neutral_v2_48k.pth',
      avatarTone: '#F59E0B',
    },
    {
      id: 'spk-nicha',
      discordId: '482190441209873408',
      displayName: 'Nicha Chaiyawat',
      handle: 'nicha_th',
      primaryLanguage: 'th',
      rvcVoiceModel: 'kestrel_clean_v2_48k.pth',
      avatarTone: '#6366F1',
    },
    {
      id: 'spk-arjun',
      discordId: '391044821902336001',
      displayName: 'Arjun Nair',
      handle: 'arjun_in',
      primaryLanguage: 'hi',
      rvcVoiceModel: 'en_broadcast_v2_48k.pth',
      avatarTone: '#14B8A6',
    },
  ];

  const insertSpeakerStmt = db.prepare(`
    INSERT INTO speakers (id, discord_id, display_name, handle, primary_language, rvc_voice_model, avatar_tone)
    VALUES (@id, @discordId, @displayName, @handle, @primaryLanguage, @rvcVoiceModel, @avatarTone)
  `);

  const seedTranscripts = [
    {
      sessionId: 'sess-apac-01',
      channelName: '#ranked-comms-asia',
      speakerId: 'spk-haruto',
      sourceLanguage: 'ja',
      sourceText: 'Aサイトにスモーク炊くから、3秒後にフラッシュ合わせて入って。',
      englishText: 'I am smoking A site now, flash and swing in together in three seconds.',
      confidence: 0.98,
      durationMs: 2850,
      latencyMs: 540,
      engineUsed: 'whisper-api',
      preTranslated: 1,
      preTranslatedTargetLang: 'en',
      preTranslatedOutput: 'Smoking A site, flash and enter in three seconds.',
      vramSnapshotMb: 5980,
      minutesAgo: 18,
    },
    {
      sessionId: 'sess-apac-01',
      channelName: '#ranked-comms-asia',
      speakerId: 'spk-minji',
      sourceLanguage: 'ko',
      sourceText: '미드 한 명 로테이션 확인했어요. B 메인 조심하세요, 오퍼레이터 들고 있어요.',
      englishText: 'Confirmed one rotating mid. Watch B main, they are holding an Operator.',
      confidence: 0.97,
      durationMs: 3120,
      latencyMs: 590,
      engineUsed: 'whisper-api',
      preTranslated: 0,
      preTranslatedTargetLang: null,
      preTranslatedOutput: null,
      vramSnapshotMb: 6020,
      minutesAgo: 16,
    },
    {
      sessionId: 'sess-apac-01',
      channelName: '#ranked-comms-asia',
      speakerId: 'spk-weilin',
      sourceLanguage: 'zh-TW',
      sourceText: '收到，我在中路架槍拖時間，你們直接進點下包。',
      englishText: 'Copy that, I will hold mid to stall their flank while you take site and plant.',
      confidence: 0.96,
      durationMs: 2640,
      latencyMs: 510,
      engineUsed: 'whisper-api',
      preTranslated: 1,
      preTranslatedTargetLang: 'en',
      preTranslatedOutput: 'Holding mid to stall; take site and plant now.',
      vramSnapshotMb: 6045,
      minutesAgo: 14,
    },
    {
      sessionId: 'sess-apac-01',
      channelName: '#ranked-comms-asia',
      speakerId: 'spk-minh',
      sourceLanguage: 'vi',
      sourceText: 'Mình còn ulti hồi máu, đẩy vào góc phải trước rồi kiểm tra heaven nhé.',
      englishText: 'I still have my heal ultimate, clear right corner first and then check heaven.',
      confidence: 0.95,
      durationMs: 2980,
      latencyMs: 630,
      engineUsed: 'local-faster-whisper',
      preTranslated: 0,
      preTranslatedTargetLang: null,
      preTranslatedOutput: null,
      vramSnapshotMb: 7420,
      minutesAgo: 11,
    },
    {
      sessionId: 'sess-apac-02',
      channelName: '#scrim-room-kr-jp',
      speakerId: 'spk-nicha',
      sourceLanguage: 'th',
      sourceText: 'รอบหน้าเราเซฟเงินก่อนดีกว่า แล้วค่อยซื้อเต็มในรอบที่สี่',
      englishText: 'Let us save next round and full buy together on round four.',
      confidence: 0.94,
      durationMs: 2510,
      latencyMs: 575,
      engineUsed: 'whisper-api',
      preTranslated: 1,
      preTranslatedTargetLang: 'en',
      preTranslatedOutput: 'Save next round, full buy together on round four.',
      vramSnapshotMb: 5910,
      minutesAgo: 8,
    },
    {
      sessionId: 'sess-apac-02',
      channelName: '#scrim-room-kr-jp',
      speakerId: 'spk-arjun',
      sourceLanguage: 'hi',
      sourceText: 'मेरा पिंग अभी स्थिर है, चलो अगले राउंड में तेज़ पुश करते हैं।',
      englishText: 'My ping is stable now, let us run a fast execute on the next round.',
      confidence: 0.96,
      durationMs: 2740,
      latencyMs: 560,
      engineUsed: 'whisper-api',
      preTranslated: 0,
      preTranslatedTargetLang: null,
      preTranslatedOutput: null,
      vramSnapshotMb: 5890,
      minutesAgo: 4,
    },
    {
      sessionId: 'sess-apac-01',
      channelName: '#ranked-comms-asia',
      speakerId: 'spk-haruto',
      sourceLanguage: 'ja',
      sourceText: 'ナイスカバー！次のラウンドはBリンクからゆっくり詰めよう。',
      englishText: 'Nice trade! Next round let us default slowly through B link.',
      confidence: 0.99,
      durationMs: 2190,
      latencyMs: 495,
      engineUsed: 'whisper-api',
      preTranslated: 1,
      preTranslatedTargetLang: 'en',
      preTranslatedOutput: 'Nice trade! Next round default slowly through B link.',
      vramSnapshotMb: 5940,
      minutesAgo: 2,
    },
  ];

  const insertTranscriptStmt = db.prepare(`
    INSERT INTO transcripts (
      session_id, channel_name, speaker_id, source_language, source_text, english_text,
      confidence, duration_ms, latency_ms, engine_used, pre_translated,
      pre_translated_target_lang, pre_translated_output, vram_snapshot_mb, created_at
    ) VALUES (
      @sessionId, @channelName, @speakerId, @sourceLanguage, @sourceText, @englishText,
      @confidence, @durationMs, @latencyMs, @engineUsed, @preTranslated,
      @preTranslatedTargetLang, @preTranslatedOutput, @vramSnapshotMb,
      datetime('now', '-' || @minutesAgo || ' minutes')
    )
  `);

  const tx = db.transaction(() => {
    for (const s of seedSpeakers) {
      insertSpeakerStmt.run(s);
    }
    for (const t of seedTranscripts) {
      insertTranscriptStmt.run(t);
    }
    db.prepare(`
      INSERT OR IGNORE INTO app_config (key, value_json)
      VALUES ('hardware_pipeline', ?)
    `).run(JSON.stringify(DEFAULT_G513QY_CONFIG));
  });
  tx();
}

export function getDb(): Database.Database {
  if (!dbInstance) {
    const candidates = [
      { dir: DATA_DIR, file: path.join(DATA_DIR, 'kestrel.db') },
      { dir: path.join(os.tmpdir(), 'kestrel-voice'), file: path.join(os.tmpdir(), 'kestrel-voice', 'kestrel.db') },
    ];

    for (const candidate of candidates) {
      try {
        fs.mkdirSync(candidate.dir, { recursive: true });
        const db = new Database(candidate.file);
        initSchema(db);
        seedInitialData(db);
        SQLITE_DB_PATH = candidate.file;
        dbInstance = db;
        return dbInstance;
      } catch {
        // Try next writable location
      }
    }

    // Ultimate fallback: in-memory SQLite so the server never fails to boot
    const memDb = new Database(':memory:');
    initSchema(memDb);
    seedInitialData(memDb);
    SQLITE_DB_PATH = ':memory:';
    dbInstance = memDb;
  }
  return dbInstance;
}

export function listSpeakers(): SpeakerRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        s.id,
        s.discord_id as discordId,
        s.display_name as displayName,
        s.handle,
        s.primary_language as primaryLanguage,
        s.rvc_voice_model as rvcVoiceModel,
        s.avatar_tone as avatarTone,
        COUNT(t.id) as utteranceCount,
        COALESCE(MAX(t.created_at), s.created_at) as lastActiveAt
      FROM speakers s
      LEFT JOIN transcripts t ON t.speaker_id = s.id
      GROUP BY s.id
      ORDER BY utteranceCount DESC, s.display_name ASC
      `
    )
    .all() as SpeakerRecord[];
  return rows;
}

export function updateSpeakerProfile(
  speakerId: string,
  updates: {
    displayName?: string;
    primaryLanguage?: AsianLanguageCode;
    rvcVoiceModel?: string;
  }
): SpeakerRecord | null {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM speakers WHERE id = ?').get(speakerId);
  if (!existing) {
    return null;
  }

  if (updates.displayName !== undefined) {
    db.prepare('UPDATE speakers SET display_name = ? WHERE id = ?').run(
      updates.displayName.trim().slice(0, 64),
      speakerId
    );
  }
  if (updates.primaryLanguage !== undefined) {
    db.prepare('UPDATE speakers SET primary_language = ? WHERE id = ?').run(
      updates.primaryLanguage,
      speakerId
    );
  }
  if (updates.rvcVoiceModel !== undefined) {
    db.prepare('UPDATE speakers SET rvc_voice_model = ? WHERE id = ?').run(
      updates.rvcVoiceModel.trim().slice(0, 96),
      speakerId
    );
  }

  return listSpeakers().find((s) => s.id === speakerId) ?? null;
}

export interface TranscriptQueryParams {
  q?: string;
  speakerId?: string;
  language?: string;
  channel?: string;
  limit?: number;
}

export function queryTranscripts(params: TranscriptQueryParams): TranscriptRecord[] {
  const db = getDb();
  const clauses: string[] = [];
  const bindings: Record<string, unknown> = {
    limit: Math.min(200, Math.max(1, params.limit ?? 100)),
  };

  if (params.q && params.q.trim().length > 0) {
    clauses.push(
      '(t.english_text LIKE @q OR t.source_text LIKE @q OR s.display_name LIKE @q OR s.handle LIKE @q)'
    );
    bindings.q = `%${params.q.trim()}%`;
  }
  if (params.speakerId && params.speakerId !== 'all') {
    clauses.push('t.speaker_id = @speakerId');
    bindings.speakerId = params.speakerId;
  }
  if (params.language && params.language !== 'all') {
    clauses.push('t.source_language = @language');
    bindings.language = params.language;
  }
  if (params.channel && params.channel !== 'all') {
    clauses.push('t.channel_name = @channel');
    bindings.channel = params.channel;
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `
      SELECT
        t.id,
        t.session_id as sessionId,
        t.channel_name as channelName,
        t.speaker_id as speakerId,
        s.display_name as speakerName,
        s.handle as speakerHandle,
        s.avatar_tone as speakerTone,
        t.source_language as sourceLanguage,
        t.source_text as sourceText,
        t.english_text as englishText,
        t.confidence,
        t.duration_ms as durationMs,
        t.latency_ms as latencyMs,
        t.engine_used as engineUsed,
        t.pre_translated as preTranslated,
        t.pre_translated_target_lang as preTranslatedTargetLang,
        t.pre_translated_output as preTranslatedOutput,
        t.vram_snapshot_mb as vramSnapshotMb,
        t.created_at as createdAt
      FROM transcripts t
      INNER JOIN speakers s ON s.id = t.speaker_id
      ${whereSql}
      ORDER BY t.created_at DESC, t.id DESC
      LIMIT @limit
      `
    )
    .all(bindings) as Array<Omit<TranscriptRecord, 'preTranslated'> & { preTranslated: number }>;

  return rows.map((row) => ({
    ...row,
    preTranslated: Boolean(row.preTranslated),
  }));
}

export interface NewTranscriptInput {
  sessionId: string;
  channelName: string;
  speakerId: string;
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
}

export function insertTranscript(entry: NewTranscriptInput): TranscriptRecord {
  const db = getDb();
  const speakerExists = db.prepare('SELECT id FROM speakers WHERE id = ?').get(entry.speakerId);
  const resolvedSpeakerId = speakerExists ? entry.speakerId : 'spk-haruto';

  const result = db
    .prepare(
      `
      INSERT INTO transcripts (
        session_id, channel_name, speaker_id, source_language, source_text, english_text,
        confidence, duration_ms, latency_ms, engine_used, pre_translated,
        pre_translated_target_lang, pre_translated_output, vram_snapshot_mb
      ) VALUES (
        @sessionId, @channelName, @speakerId, @sourceLanguage, @sourceText, @englishText,
        @confidence, @durationMs, @latencyMs, @engineUsed, @preTranslated,
        @preTranslatedTargetLang, @preTranslatedOutput, @vramSnapshotMb
      )
      `
    )
    .run({
      ...entry,
      speakerId: resolvedSpeakerId,
      preTranslated: entry.preTranslated ? 1 : 0,
    });

  const inserted = db
    .prepare(
      `
      SELECT
        t.id,
        t.session_id as sessionId,
        t.channel_name as channelName,
        t.speaker_id as speakerId,
        s.display_name as speakerName,
        s.handle as speakerHandle,
        s.avatar_tone as speakerTone,
        t.source_language as sourceLanguage,
        t.source_text as sourceText,
        t.english_text as englishText,
        t.confidence,
        t.duration_ms as durationMs,
        t.latency_ms as latencyMs,
        t.engine_used as engineUsed,
        t.pre_translated as preTranslated,
        t.pre_translated_target_lang as preTranslatedTargetLang,
        t.pre_translated_output as preTranslatedOutput,
        t.vram_snapshot_mb as vramSnapshotMb,
        t.created_at as createdAt
      FROM transcripts t
      INNER JOIN speakers s ON s.id = t.speaker_id
      WHERE t.id = ?
      `
    )
    .get(result.lastInsertRowid) as Omit<TranscriptRecord, 'preTranslated'> & {
    preTranslated: number;
  };

  return {
    ...inserted,
    preTranslated: Boolean(inserted.preTranslated),
  };
}

export function deleteTranscriptById(id: number): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM transcripts WHERE id = ?').run(id);
  return res.changes > 0;
}

export function getSavedConfig(): HardwareAndPipelineConfig {
  const db = getDb();
  const row = db
    .prepare("SELECT value_json FROM app_config WHERE key = 'hardware_pipeline'")
    .get() as { value_json: string } | undefined;

  if (!row) {
    return DEFAULT_G513QY_CONFIG;
  }

  try {
    const parsed = JSON.parse(row.value_json) as Partial<HardwareAndPipelineConfig>;
    return {
      ...DEFAULT_G513QY_CONFIG,
      ...parsed,
    };
  } catch {
    return DEFAULT_G513QY_CONFIG;
  }
}

export function saveHardwareConfig(
  incoming: Partial<HardwareAndPipelineConfig>
): HardwareAndPipelineConfig {
  const db = getDb();
  const current = getSavedConfig();
  const sanitizedApplioHost =
    incoming.applioLocalHost === 'localhost' || incoming.applioLocalHost === '127.0.0.1'
      ? incoming.applioLocalHost
      : current.applioLocalHost;
  const sanitizedWhisperHost =
    incoming.whisperLocalHost === 'localhost' || incoming.whisperLocalHost === '127.0.0.1'
      ? incoming.whisperLocalHost
      : current.whisperLocalHost;

  const merged: HardwareAndPipelineConfig = {
    ...current,
    ...incoming,
    applioLocalHost: sanitizedApplioHost,
    applioLocalPort: Math.min(65535, Math.max(1024, Number(incoming.applioLocalPort ?? current.applioLocalPort) || 6969)),
    whisperLocalHost: sanitizedWhisperHost,
    whisperLocalPort: Math.min(65535, Math.max(1024, Number(incoming.whisperLocalPort ?? current.whisperLocalPort) || 7777)),
    chunkWindowSec: Math.min(6.0, Math.max(1.5, Number(incoming.chunkWindowSec ?? current.chunkWindowSec) || 3.5)),
    beamSize: Math.min(5, Math.max(1, Math.round(Number(incoming.beamSize ?? current.beamSize) || 3))),
    vramCapGb: Math.min(10.5, Math.max(3.5, Number(incoming.vramCapGb ?? current.vramCapGb) || 6.5)),
  };

  db.prepare(
    `
    INSERT INTO app_config (key, value_json, updated_at)
    VALUES ('hardware_pipeline', ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
    `
  ).run(JSON.stringify(merged));

  return merged;
}
