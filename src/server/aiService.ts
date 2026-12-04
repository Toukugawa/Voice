import { GoogleGenAI, Type } from '@google/genai';
import type { AsianLanguageCode } from '../types/kestrel.ts';

const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
const openaiApiKey = process.env.OPENAI_API_KEY?.trim() || '';

const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ttsAi = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

export function getServerCapabilities() {
  return {
    openaiWhisperConfigured: Boolean(openaiApiKey && openaiApiKey !== 'MY_OPENAI_API_KEY'),
    geminiConfigured: Boolean(geminiApiKey && geminiApiKey !== 'MY_GEMINI_API_KEY'),
    discordTokenConfigured: Boolean(process.env.DISCORD_BOT_TOKEN?.trim()),
  };
}

export interface TranscriptionResult {
  sourceLanguage: AsianLanguageCode;
  sourceText: string;
  englishText: string;
  confidence: number;
  engineUsed: string;
  latencyMs: number;
}

function normalizeLanguageCode(raw: string | undefined): AsianLanguageCode {
  if (!raw) return 'en';
  const l = raw.trim().toLowerCase();
  const map: Record<string, AsianLanguageCode> = {
    en: 'en',
    english: 'en',
    ja: 'ja',
    jp: 'ja',
    japanese: 'ja',
    ko: 'ko',
    kr: 'ko',
    korean: 'ko',
    zh: 'zh-CN',
    'zh-cn': 'zh-CN',
    chinese: 'zh-CN',
    mandarin: 'zh-CN',
    'zh-tw': 'zh-TW',
    yue: 'yue',
    cantonese: 'yue',
    vi: 'vi',
    vietnamese: 'vi',
    th: 'th',
    thai: 'th',
    id: 'id',
    indonesian: 'id',
    tl: 'tl',
    fil: 'tl',
    tagalog: 'tl',
    filipino: 'tl',
    ms: 'ms',
    malay: 'ms',
    hi: 'hi',
    hindi: 'hi',
    bn: 'bn',
    bengali: 'bn',
    ta: 'ta',
    tamil: 'ta',
    ur: 'ur',
    urdu: 'ur',
    my: 'my',
    burmese: 'my',
    km: 'km',
    khmer: 'km',
    lo: 'lo',
    lao: 'lo',
    mn: 'mn',
    mongolian: 'mn',
  };
  return map[l] ?? 'en';
}

export async function transcribeAudioBuffer(
  buffer: Buffer,
  mimeType: string,
  preferredEngine: 'whisper-local-server' | 'whisper-api' | 'local-faster-whisper'
): Promise<TranscriptionResult> {
  const startedAt = Date.now();

  // 1. Primary path: Real OpenAI Whisper API when OPENAI_API_KEY is present on the server
  if (openaiApiKey && preferredEngine === 'whisper-api') {
    const ext = mimeType.includes('wav')
      ? 'wav'
      : mimeType.includes('mp3') || mimeType.includes('mpeg')
        ? 'mp3'
        : 'webm';
    const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });

    const translateForm = new FormData();
    translateForm.append('file', blob, `voice_chunk.${ext}`);
    translateForm.append('model', 'whisper-1');
    translateForm.append('response_format', 'verbose_json');

    const translateRes = await fetch('https://api.openai.com/v1/audio/translations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiApiKey}`,
      },
      body: translateForm,
    });

    if (!translateRes.ok) {
      const errBody = await translateRes.text();
      throw new Error(`OpenAI Whisper API error (${translateRes.status}): ${errBody.slice(0, 200)}`);
    }

    const translatedJson = (await translateRes.json()) as {
      text?: string;
      language?: string;
    };

    const sourceLang = normalizeLanguageCode(translatedJson.language);
    const englishText = (translatedJson.text ?? '').trim();

    // Also fetch native-script transcription when non-English so DB stores both source script + English
    let sourceText = englishText;
    if (sourceLang !== 'en') {
      const transcribeForm = new FormData();
      transcribeForm.append('file', blob, `voice_chunk.${ext}`);
      transcribeForm.append('model', 'whisper-1');
      const transcribeRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiApiKey}`,
        },
        body: transcribeForm,
      });
      if (transcribeRes.ok) {
        const nativeJson = (await transcribeRes.json()) as { text?: string };
        if (nativeJson.text?.trim()) {
          sourceText = nativeJson.text.trim();
        }
      }
    }

    return {
      sourceLanguage: sourceLang,
      sourceText,
      englishText,
      confidence: 0.97,
      engineUsed: 'whisper-api',
      latencyMs: Date.now() - startedAt,
    };
  }

  // 2. Built-in Server-Side Audio Transcription via @google/genai (gemini-3.5-transcribe + gemini-3.1-flash-lite)
  if (!ai) {
    throw new Error(
      'No transcription API key configured on the server. Set OPENAI_API_KEY or GEMINI_API_KEY in Settings > Secrets.'
    );
  }

  const base64Audio = buffer.toString('base64');
  const transcribeResponse = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || 'audio/webm',
            data: base64Audio,
          },
        },
        {
          text: 'Transcribe this Discord voice channel audio verbatim in its original spoken language (supporting all Asian languages including Japanese, Korean, Mandarin, Cantonese, Vietnamese, Thai, Indonesian, Tagalog, Hindi, Burmese, Khmer, Lao, Bengali, Tamil, Urdu, Mongolian, and English). Return only the spoken transcript.',
        },
      ],
    },
  });

  const rawTranscript = (transcribeResponse.text ?? '').trim();
  if (!rawTranscript) {
    throw new Error('No speech detected in the recorded audio clip.');
  }

  const translated = await translateTextLightweight(rawTranscript, 'en');

  return {
    sourceLanguage: translated.detectedLanguage,
    sourceText: rawTranscript,
    englishText: translated.translatedText,
    confidence: 0.96,
    engineUsed: 'gemini-3.5-transcribe',
    latencyMs: Date.now() - startedAt,
  };
}

export async function translateTextLightweight(
  text: string,
  targetLanguage: AsianLanguageCode
): Promise<{
  detectedLanguage: AsianLanguageCode;
  translatedText: string;
  latencyMs: number;
}> {
  const startedAt = Date.now();
  if (!ai) {
    throw new Error(
      'Translation model unavailable: configure GEMINI_API_KEY in Settings > Secrets.'
    );
  }

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: `Detect the spoken language of this Discord voice message and translate it cleanly and naturally into target language code "${targetLanguage}". Preserve gaming callout terminology accurately.\n\nMessage:\n${text}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedLanguage: {
            type: Type.STRING,
            description:
              'ISO language code (e.g. en, ja, ko, zh-CN, zh-TW, yue, vi, th, id, tl, ms, hi, bn, ta, ur, my, km, lo, mn)',
          },
          translatedText: {
            type: Type.STRING,
            description: 'Accurate, natural spoken translation into the requested target language.',
          },
        },
        required: ['detectedLanguage', 'translatedText'],
      },
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawJson) as {
    detectedLanguage?: string;
    translatedText?: string;
  };

  return {
    detectedLanguage: normalizeLanguageCode(parsed.detectedLanguage),
    translatedText: (parsed.translatedText ?? text).trim(),
    latencyMs: Date.now() - startedAt,
  };
}

export async function synthesizePreTranslatedAudio(
  translatedText: string,
  voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' = 'Kore'
): Promise<{ audioBase64: string; mimeType: string; latencyMs: number } | null> {
  if (!ttsAi || !translatedText.trim()) {
    return null;
  }
  const startedAt = Date.now();
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: translatedText.slice(0, 400),
            speechMetadata: {
              style: 'Clear, natural voice chat delivery ready for RVC conversion',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    return null;
  }
  return {
    audioBase64: base64Audio,
    mimeType: 'audio/wav',
    latencyMs: Date.now() - startedAt,
  };
}
