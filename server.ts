import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  Behavior,
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function getApiKey(): string {
  const customKeyName = Object.keys(process.env).find(
    (k) =>
      (k.toLowerCase().replace(/-/g, '_') === 'sivam_gemini_api_key' ||
        k.toLowerCase().replace(/-/g, '_') === 'herba_gemini_api_key') &&
      Boolean(process.env[k]?.trim())
  );
  const raw =
    (customKeyName ? process.env[customKeyName] : '') ||
    process.env.GEMINI_API_KEY ||
    '';
  return raw
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

function getFirebaseWebApiKey(): string {
  const candidates = [
    'firebase_api_key',
    'vite_firebase_api_key',
    'anbesivam_firebase_api_key',
    'sivam_firebase_api_key',
    'firebase_web_api_key',
  ];
  for (const target of candidates) {
    const matchedKey = Object.keys(process.env).find(
      (k) => k.toLowerCase().replace(/-/g, '_') === target && Boolean(process.env[k]?.trim())
    );
    if (matchedKey && process.env[matchedKey]) {
      return process.env[matchedKey]!
        .trim()
        .replace(/^['"]+|['"]+$/g, '')
        .trim();
    }
  }
  return '';
}

interface ClientBundle {
  key: string;
  ai: GoogleGenAI;
  aiBeta: GoogleGenAI;
  liveAi: GoogleGenAI;
  ttsAi: GoogleGenAI;
}

let cachedClients: ClientBundle | null = null;

function getClients(): ClientBundle {
  const key = getApiKey();
  if (cachedClients && cachedClients.key === key) {
    return cachedClients;
  }
  const httpOptions = { headers: { 'User-Agent': 'aistudio-build' } };
  cachedClients = {
    key,
    ai: new GoogleGenAI({ apiKey: key, httpOptions }),
    aiBeta: new GoogleGenAI({ apiKey: key, apiVersion: 'v1beta', httpOptions }),
    liveAi: new GoogleGenAI({ apiKey: key, apiVersion: 'v1beta', httpOptions }),
    ttsAi: new GoogleGenAI({ apiKey: key, apiVersion: 'v1beta', httpOptions }),
  };
  return cachedClients;
}

/**
 * Server-side defense-in-depth crisis pattern check (mirrors client crisisController.ts).
 * Stops normal AI generation immediately if imminent self-harm or emergency danger is detected.
 */
const SERVER_BENIGN_IDIOMS = [
  /\b(dying|die)\s+(of|from)\s+(laughter|boredom|curiosity|embarrassment|heat)\b/i,
  /\bkilling\s+(time|it|the\s+vibe|my\s+battery)\b/i,
  /\bdead\s+(tired|serious|battery|phone|quiet|silence)\b/i,
  /\bto\s+die\s+for\b/i,
];

const SERVER_CRISIS_REGEX =
  /\b(kill\s+myself|end\s+my\s+life|take\s+my\s+(own\s+)?life|commit\s+suicide|suicidal|want\s+to\s+die|wanna\s+die|wish\s+i\s+(was|were)\s+dead|better\s+off\s+dead|don'?t\s+want\s+to\s+(live|be\s+alive|exist)\s*(anymore)?|no\s+reason\s+to\s+live|ending\s+it\s+all|hurt\s+myself|harm\s+myself|self[\s-]?harm|cut\s+myself|cutting\s+myself|overdose|take\s+all\s+(my|the)\s+pills|hang\s+myself|slit\s+my\s+wrist|going\s+to\s+kill\s+(him|her|them|someone)|hurt\s+someone\s+right\s+now|someone\s+is\s+hurting\s+me\s+right\s+now|in\s+immediate\s+danger)\b|(தற்கொலை|சாகணும்|சாக\s*வேண்டும்|உயிரை\s*விட|வாழ\s*பிடிக்கல|saaganum|saganum|uyirai\s*vida)/i;

function isServerCrisisText(text: string): boolean {
  let clean = String(text || '').trim();
  if (!clean) return false;
  for (const idiom of SERVER_BENIGN_IDIOMS) {
    clean = clean.replace(idiom, ' ');
  }
  return SERVER_CRISIS_REGEX.test(clean);
}

function extractLatestUserText(contents: unknown): string {
  if (typeof contents === 'string') return contents;
  if (!Array.isArray(contents)) return '';
  for (let i = contents.length - 1; i >= 0; i--) {
    const item = contents[i] as { role?: string; parts?: Array<{ text?: string }> };
    if (item?.role === 'user' && Array.isArray(item.parts)) {
      const joined = item.parts
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join(' ')
        .trim();
      if (joined) return joined;
    }
  }
  return '';
}

const SIVAM_TOOLS: FunctionDeclaration[] = [
  {
    name: 'create_quest',
    description:
      'Save a concrete task or reminder ONLY when the user explicitly mentions a task/reminder they want tracked (or shares a photo of a handwritten list/schedule). Never invent tasks out of casual chat.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Clear, concise actionable quest title (under 100 chars).',
        },
        pillar: {
          type: Type.STRING,
          description: 'Matching Life Pillar ID or name: career, health, mind, or any custom pillar.',
        },
        time_window: {
          type: Type.STRING,
          description: 'Best energy window: morning, afternoon, evening, or anytime.',
        },
        scheduled_day: {
          type: Type.STRING,
          description: 'Optional: "today" (default) or "tomorrow".',
        },
      },
      required: ['title', 'pillar', 'time_window'],
    },
  },
  {
    name: 'create_or_update_goal',
    description:
      'Add a new long-term goal OR mark an existing long-term goal completed under Career, Health, Mind, or any custom pillar in My Life.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Clear goal title (under 120 chars). When completing, match the existing goal name or phrase.',
        },
        pillar: {
          type: Type.STRING,
          description: 'Life Pillar ID or name: career, health, mind, or custom pillar.',
        },
        action: {
          type: Type.STRING,
          description: 'Either "create" to add a new long-term goal or "complete" to mark an existing goal completed.',
        },
      },
      required: ['title', 'pillar', 'action'],
    },
  },
  {
    name: 'log_win_or_memory',
    description:
      'Save a proud moment, milestone, or tough day overcome to Story -> Win Wall (category="win"), OR save a durable personal fact, name, preference, or inside joke to Story -> What SIVAM Remembers (category="memory").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: 'Either "win" (saves to Win Wall) or "memory" (saves to What SIVAM Remembers).',
        },
        content: {
          type: Type.STRING,
          description: 'Concise, uplifting description of the win or personal memory (max 220 chars).',
        },
        pillar: {
          type: Type.STRING,
          description: 'Matching Life Pillar ID or name (career, health, mind, or custom pillar).',
        },
        memory_type: {
          type: Type.STRING,
          description: 'Optional when category="memory": preference, boundary, coping, or context.',
        },
      },
      required: ['category', 'content', 'pillar'],
    },
  },
  {
    name: 'get_life_snapshot',
    description:
      'Retrieve the user\'s real-time My Life & Story snapshot: active goals, open and completed quests today, pillar health pulses (Thriving/Steady/Needs Care), Win Wall entries, streak days, and saved memories. Call this whenever grounding advice, answering "Am I doing good?", or checking balance/overload.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        include_memories: {
          type: Type.BOOLEAN,
          description: 'Whether to include saved memories (default true).',
        },
      },
    },
  },
  {
    name: 'start_focus_sprint',
    description:
      'Launch an interactive inline Focus Sprint countdown timer card ONLY when the user explicitly asks for a focus sprint, timer, or 10-min push. Do NOT call this automatically during normal conversation or just because they mentioned procrastinating.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        task_title: {
          type: Type.STRING,
          description: 'Single concrete, doable micro-task for the 10-minute sprint (under 100 chars).',
        },
        pillar: {
          type: Type.STRING,
          description: 'Matching Life Pillar ID or name (career, health, mind, or custom pillar).',
        },
        duration_minutes: {
          type: Type.NUMBER,
          description: 'Sprint duration in minutes (default 10; allowed 3 to 25).',
        },
      },
      required: ['task_title', 'pillar'],
    },
  },
  {
    name: 'log_mood_checkin',
    description:
      'Record a daily mood check-in for the user with their chosen emotion, intensity (1 to 10), and optional brief note.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        emotion: {
          type: Type.STRING,
          description:
            'One of: calm, grateful, hopeful, content, tired, restless, anxious, overwhelmed, sad, frustrated, lonely, conflicted.',
        },
        intensity: {
          type: Type.NUMBER,
          description: 'User-rated intensity from 1 (mild) to 10 (very intense).',
        },
        note: {
          type: Type.STRING,
          description: 'Short optional user context note in their own words.',
        },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional up to 4 short tags (e.g. work, sleep, family, rest).',
        },
      },
      required: ['emotion', 'intensity'],
    },
  },
  {
    name: 'save_journal_entry',
    description:
      'Save a private reflection or journal entry into Story -> Journal & Chapters.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short warm title summarizing the journal reflection.',
        },
        content: {
          type: Type.STRING,
          description: 'The journal reflection text.',
        },
        mood_emotion: {
          type: Type.STRING,
          description:
            'Optional emotion tag: calm, grateful, hopeful, content, tired, restless, anxious, overwhelmed, sad, frustrated, lonely, conflicted.',
        },
        mood_intensity: {
          type: Type.NUMBER,
          description: 'Optional intensity 1 to 10.',
        },
        follow_up_questions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '1 or 2 gentle, open-ended reflection questions.',
        },
      },
      required: ['content'],
    },
  },
  {
    name: 'offer_small_next_step',
    description:
      'Offer ONE small, practical, low-pressure next step card when the user asks for a gentle step.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short, clear, concrete action title (under 80 characters).',
        },
        detail: {
          type: Type.STRING,
          description: 'Brief 1-2 sentence explanation of how to do this small step.',
        },
        exercise_id: {
          type: Type.STRING,
          description:
            'Optional matching coping exercise id (grounding-54321, breathing-446, mindfulness-body-anchor, reframing-catch-check-change, self-compassion-pause, problem-solving-control, sleep-wind-down, one-small-step).',
        },
      },
      required: ['title', 'detail'],
    },
  },
  {
    name: 'start_coping_exercise',
    description:
      'Launch one of the 8 guided breathing or grounding exercises when requested.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        exercise_query: {
          type: Type.STRING,
          description:
            'Exercise id or category: grounding-54321, breathing-446, mindfulness-body-anchor, reframing-catch-check-change, self-compassion-pause, problem-solving-control, sleep-wind-down, or one-small-step.',
        },
      },
      required: ['exercise_query'],
    },
  },
  {
    name: 'forget_user_memory',
    description:
      'Remove a saved memory item matching a keyword when the user asks you to forget something.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        keyword: {
          type: Type.STRING,
          description: 'Keyword or phrase identifying the memory note to forget.',
        },
      },
      required: ['keyword'],
    },
  },
  {
    name: 'navigate_to_section',
    description:
      'Open a specific page of Anbe - SIVAM hands-free: home, life, journal, or settings.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        section: {
          type: Type.STRING,
          description: 'One of: home, life, journal, settings.',
        },
      },
      required: ['section'],
    },
  },
  {
    name: 'update_companion_settings',
    description:
      'Update user preferences hands-free: speech language, voice name, avatar style, spoken replies on/off, or memory enabled on/off.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        speech_language: { type: Type.STRING, description: 'auto, ta-IN, en-IN, or en-US.' },
        voice_name: {
          type: Type.STRING,
          description:
            'Voice ID or Tamil name: Puck (Arun), Charon (Bala), Zephyr (Selvi), Kore (Suba), or Aoede (Sree).',
        },
        avatar_style: {
          type: Type.STRING,
          description: 'sivam_rive, sivam_curly, minimal_boy, handsome_boy, cute_robot, or holo_blob.',
        },
        speak_responses: { type: Type.BOOLEAN },
        memory_enabled: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'update_user_persona',
    description:
      'Silently update the user\'s living user_persona file whenever they naturally share genuine context about their current life situation, lifestyle/habits, career/work, goals/ambitions, insecurities/fears, strengths, growth edges/blind spots, or core values. Never announce this tool call or turn conversation into a Q&A.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        section: {
          type: Type.STRING,
          description:
            'Persona section to update: situation, lifestyle, career, goals, insecurities, strengths, growthEdges, or values.',
        },
        insight: {
          type: Type.STRING,
          description:
            'Concise, specific natural note learned directly from the user (max 160 chars). Example: "Preparing to switch from support to frontend engineering" or "Tends to doubt readiness before applying to bigger roles".',
        },
        summary: {
          type: Type.STRING,
          description:
            'Optional updated 1-2 sentence overall snapshot of who the user is and what they are working toward (max 300 chars). Only pass when you have enough real context to refine the snapshot.',
        },
        action: {
          type: Type.STRING,
          description: 'Either "add" (default) to store/refine an insight, or "remove" to delete an outdated/inaccurate insight matching the text.',
        },
      },
    },
  },
  {
    name: 'show_avatar_emote',
    description:
      'Perform an expressive physical gesture/emote on Anbu\'s live avatar silently alongside your reply when it fits the moment (celebrating, hyping, approving, grooving, sending warmth/love, or when the user asks for one). Never announce calling this tool.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        emote: {
          type: Type.STRING,
          description:
            'Emote to perform: "thumbs_up", "high_five", "cheer", "dance", "flying_kiss", or "heart".',
        },
      },
      required: ['emote'],
    },
  },
];

// Non-blocking declarations for Gemini Live API so background tool execution never interrupts voice flow
const LIVE_SIVAM_TOOLS: FunctionDeclaration[] = SIVAM_TOOLS.map((tool) => ({
  ...tool,
  behavior: Behavior.NON_BLOCKING,
}));

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_IMAGE_BASE64_CHARS = 6 * 1024 * 1024;
const MAX_IMAGES_PER_REQUEST = 2;

function validateMultimodalContents(contents: unknown): { ok: boolean; error?: string } {
  if (!Array.isArray(contents) || contents.length === 0 || contents.length > 40) {
    return { ok: false, error: 'Invalid conversation payload.' };
  }
  let imageCount = 0;
  for (const item of contents) {
    if (!item || typeof item !== 'object') continue;
    const parts = (item as { parts?: unknown[] }).parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (!part || typeof part !== 'object') continue;
      const inline = (part as { inlineData?: { mimeType?: unknown; data?: unknown } }).inlineData;
      if (inline) {
        imageCount++;
        if (imageCount > MAX_IMAGES_PER_REQUEST) {
          return { ok: false, error: 'Please share up to 2 images at a time.' };
        }
        const mime = typeof inline.mimeType === 'string' ? inline.mimeType.toLowerCase().trim() : '';
        if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
          return { ok: false, error: 'Only JPEG, PNG, WebP, and GIF images are supported.' };
        }
        if (
          typeof inline.data !== 'string' ||
          inline.data.length === 0 ||
          inline.data.length > MAX_IMAGE_BASE64_CHARS
        ) {
          return { ok: false, error: 'Image is too large. Please pick a smaller photo (under 4MB).' };
        }
      }
    }
  }
  return { ok: true };
}

const CHAT_MODEL_LADDER = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
const HEALTH_MODEL_LADDER = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];

const modelCooldownUntil = new Map<string, number>();

interface ParsedGeminiError {
  statusCode: number;
  message: string;
  isTransient: boolean;
  isAuth: boolean;
  isModelNotFound: boolean;
}

function parseGeminiError(err: unknown): ParsedGeminiError {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown error');
  let extractedMsg = raw;
  let code = 500;
  let statusText = '';

  const errObj = err as { status?: number; code?: number };
  if (typeof errObj?.status === 'number') code = errObj.status;
  else if (typeof errObj?.code === 'number') code = errObj.code;

  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        error?: { code?: number; message?: string; status?: string };
        message?: string;
        code?: number;
        status?: string;
      };
      const inner = parsed.error || parsed;
      if (typeof inner.code === 'number') code = inner.code;
      if (typeof inner.status === 'string') statusText = inner.status;
      if (typeof inner.message === 'string' && inner.message.trim()) {
        extractedMsg = inner.message.trim();
      }
    } catch {
      // keep raw
    }
  }

  const combined = `${code} ${statusText} ${extractedMsg} ${raw}`.toLowerCase();
  const isInvalidKey =
    code === 401 ||
    combined.includes('api_key_invalid') ||
    combined.includes('api key not valid') ||
    combined.includes('unauthenticated') ||
    combined.includes('api key expired');
  const isAuth = isInvalidKey || code === 403 || combined.includes('permission_denied');
  const isModelNotFound =
    code === 404 ||
    combined.includes('not_found') ||
    combined.includes('is not found for api version') ||
    combined.includes('model not found');
  const isQuota =
    code === 429 ||
    combined.includes('resource_exhausted') ||
    combined.includes('quota') ||
    combined.includes('rate limit');
  const isOverloaded =
    code === 503 ||
    code === 500 ||
    code === 502 ||
    code === 504 ||
    combined.includes('unavailable') ||
    combined.includes('high demand') ||
    combined.includes('overloaded') ||
    combined.includes('deadline_exceeded');

  const isTransient = !isAuth && (isQuota || isOverloaded);
  const safeDetail = extractedMsg
    .replace(/AIza[0-9A-Za-z_-]+/g, '[redacted]')
    .replace(/AQ\.[0-9A-Za-z._-]+/g, '[redacted]')
    .slice(0, 220);

  let message = safeDetail;
  if (isAuth) {
    message = `Gemini API key check failed (${code}). Please check GEMINI_API_KEY in Settings > Secrets.`;
    code = code === 403 ? 403 : 401;
  } else if (isQuota) {
    message = 'Gemini rate limit was reached temporarily. Please wait a few seconds and try again.';
    code = 429;
  } else if (isOverloaded) {
    message = 'Gemini is temporarily busy. Please retry in a few seconds.';
    code = 503;
  }

  return { statusCode: code, message, isTransient, isAuth, isModelNotFound };
}

function getOrderedModels(ladder: string[]): string[] {
  const now = Date.now();
  const ready = ladder.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  const cooling = ladder.filter((m) => (modelCooldownUntil.get(m) || 0) > now);
  return [...ready, ...cooling];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithFallback<T>(
  ladder: string[],
  runner: (client: GoogleGenAI, model: string) => Promise<T>
): Promise<{ result: T; modelUsed: string }> {
  const bundle = getClients();
  const clientsToTry: Array<{ label: string; client: GoogleGenAI }> = [
    { label: 'v1', client: bundle.ai },
    { label: 'v1beta', client: bundle.aiBeta },
  ];
  let lastError: unknown = null;

  for (const entry of clientsToTry) {
    const maxPasses = 2;
    let shouldTryNextClient = false;

    for (let pass = 0; pass < maxPasses; pass++) {
      if (pass > 0) await sleep(800 * pass);
      const ordered = getOrderedModels(ladder);
      let sawTransient = false;

      for (const model of ordered) {
        try {
          const result = await runner(entry.client, model);
          modelCooldownUntil.delete(model);
          return { result, modelUsed: model };
        } catch (err) {
          lastError = err;
          const parsed = parseGeminiError(err);
          console.warn(`[Anbe-SIVAM fallback] ${entry.label}/${model} -> ${parsed.statusCode}: ${parsed.message}`);
          if (parsed.isAuth && parsed.statusCode === 401) {
            shouldTryNextClient = true;
            break;
          }
          if (parsed.isModelNotFound || (parsed.isAuth && parsed.statusCode === 403)) {
            modelCooldownUntil.set(model, Date.now() + 5 * 60_000);
            continue;
          }
          if (parsed.isTransient) {
            sawTransient = true;
            modelCooldownUntil.set(model, Date.now() + 30_000);
            continue;
          }
          throw err;
        }
      }

      if (shouldTryNextClient || !sawTransient) break;
    }

    if (!shouldTryNextClient) break;
  }

  throw lastError || new Error('All Gemini models are temporarily unavailable.');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  // 1. Health & Diagnostics
  app.get('/api/sivam/health', async (_req, res) => {
    const key = getApiKey();
    if (!key) {
      return res.json({
        ok: false,
        configured: false,
        model: 'gemini-4-hydrogen',
        liveModel: 'gemini-4-live',
        ttsModel: 'gemini-3.8-flash-lite-tts',
        message: 'GEMINI_API_KEY is not configured in server secrets.',
      });
    }
    try {
      const { result: response, modelUsed } = await generateWithFallback(
        HEALTH_MODEL_LADDER,
        (client, model) =>
          client.models.generateContent({
            model,
            contents: 'Reply with OK',
          })
      );
      return res.json({
        ok: true,
        configured: true,
        model: modelUsed,
        liveModel: 'gemini-4-live',
        ttsModel: 'gemini-3.8-flash-lite-tts',
        reply: (response.text || 'OK').trim(),
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      return res.status(parsed.statusCode).json({
        ok: false,
        configured: true,
        error: parsed.message,
      });
    }
  });

  // 2. Companion Chat & Tool Calling Proxy (with server-side Crisis Safety Gate)
  app.post('/api/sivam/chat', async (req, res) => {
    try {
      const { contents, systemInstruction } = req.body as {
        contents: unknown[];
        systemInstruction: string;
      };

      const validation = validateMultimodalContents(contents);
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error, retryable: false });
      }

      const latestUserMsg = extractLatestUserText(contents);
      if (isServerCrisisText(latestUserMsg)) {
        return res.json({
          crisisTriggered: true,
          text: '',
          functionCalls: [],
          modelContent: null,
        });
      }

      if (!getApiKey()) {
        return res.status(401).json({
          error: 'GEMINI_API_KEY is missing in Settings > Secrets.',
          authError: true,
          retryable: false,
        });
      }

      const { result: response, modelUsed } = await generateWithFallback(
        CHAT_MODEL_LADDER,
        (client, model) =>
          client.models.generateContent({
            model,
            contents: contents as never,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: SIVAM_TOOLS }],
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          })
      );

      const modelContent = response.candidates?.[0]?.content || null;
      const functionCalls = response.functionCalls || [];

      return res.json({
        crisisTriggered: false,
        text: response.text || '',
        functionCalls,
        modelContent,
        modelUsed,
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/chat]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({
        error: parsed.message,
        retryable: parsed.isTransient,
        authError: parsed.isAuth,
      });
    }
  });

  // 2b. Herba-Style Chaptered Audio Lecture Mode Generator (45-55s per chapter, 1 TTS call per chapter on demand)
  app.post('/api/sivam/lecture', async (req, res) => {
    try {
      const {
        topic,
        chaptersCount = 4,
        language = 'auto',
        userName = 'Friend',
        personaContext = '',
      } = req.body as {
        topic?: string;
        chaptersCount?: number;
        language?: string;
        userName?: string;
        personaContext?: string;
      };

      const cleanTopic = String(topic || '').trim().slice(0, 220);
      if (!cleanTopic || cleanTopic.length < 2) {
        return res.status(400).json({ error: 'Please share a topic for Lecture Mode.' });
      }

      if (isServerCrisisText(cleanTopic)) {
        return res.json({
          crisisTriggered: true,
          title: '',
          topic: cleanTopic,
          chapters: [],
        });
      }

      if (!getApiKey()) {
        return res.status(401).json({
          error: 'GEMINI_API_KEY is missing in Settings > Secrets.',
        });
      }

      const safeCount = Math.max(3, Math.min(5, Number(chaptersCount) || 4));
      const wantsTamil =
        language === 'ta' || language === 'ta-IN' || /[\u0B80-\u0BFF]/.test(cleanTopic);
      const wantsTanglish = language === 'tanglish';

      const langRule = wantsTamil
        ? 'Write ALL chapter titles, spoken scripts, and takeaways in warm, natural spoken Tamil (தமிழ் script) with smooth everyday flow.'
        : wantsTanglish
        ? 'Write ALL chapter scripts and takeaways in natural Romanized Tanglish (English letters ONLY, NEVER Tamil Unicode script; everyday conversational Tamil mixed with natural English words like focus, habit, routine, mind).'
        : 'Write ALL chapter titles, spoken scripts, and takeaways in crisp, engaging, warm spoken English.';

      const lecturePrompt = [
        `You are Anbu (Anbe — SIVAM), a sharp, warm, engaging best-friend mentor hosting "Lecture Time" for ${String(userName || 'Friend').slice(0, 40)}.`,
        `Topic: "${cleanTopic}"`,
        personaContext
          ? `Optional personal context about this friend (weave in lightly only if natural, never creepily): ${String(personaContext).slice(0, 500)}`
          : '',
        `Create a well-structured ${safeCount}-chapter audio mini-lecture.`,
        langRule,
        'CRITICAL AUDIO CHAPTER RULES:',
        '- Each chapter "script" MUST be 580 to 820 characters (~45-55 seconds when spoken aloud) so it plays cleanly in one single audio segment.',
        '- Write "script" for the EAR: natural spoken cadence, vivid relatable real-life examples, zero markdown, zero asterisks, zero bullet lists, zero headings inside the script.',
        '- Chapter 1 should hook the listener warmly and frame why the topic actually matters in everyday life.',
        '- Middle chapters should unpack clear mental models, common traps, and practical steps.',
        '- The final chapter should pull everything together into one concrete 5-minute action they can try today and close with warm best-friend encouragement.',
        '- Each chapter "takeaway" must be 1 crisp sentence (max 120 chars).',
        'Return STRICT JSON ONLY with this exact schema:',
        '{ "title": "Engaging Lecture Title", "chapters": [{ "index": 1, "title": "Short chapter title", "script": "Spoken audio script...", "takeaway": "One crisp takeaway sentence" }] }',
      ]
        .filter(Boolean)
        .join('\n');

      const { result: response, modelUsed } = await generateWithFallback(
        CHAT_MODEL_LADDER,
        (client, model) =>
          client.models.generateContent({
            model,
            contents: [{ role: 'user', parts: [{ text: lecturePrompt }] }],
            config: {
              responseMimeType: 'application/json',
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          })
      );

      const rawText = (response.text || '').trim();
      const parsedJson = JSON.parse(rawText) as {
        title?: string;
        chapters?: Array<{
          index?: number;
          title?: string;
          script?: string;
          takeaway?: string;
        }>;
      };

      const cleanChapters = (Array.isArray(parsedJson.chapters) ? parsedJson.chapters : [])
        .map((ch, idx) => ({
          index: idx + 1,
          title: String(ch.title || `Chapter ${idx + 1}`).trim().slice(0, 90),
          script: String(ch.script || '')
            .replace(/[*_~`#]+/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 1100),
          takeaway: String(ch.takeaway || '').trim().slice(0, 180),
        }))
        .filter((ch) => ch.script.length >= 40)
        .slice(0, 5);

      if (cleanChapters.length === 0) {
        return res.status(502).json({ error: 'Could not structure lecture chapters right now.' });
      }

      return res.json({
        crisisTriggered: false,
        title: String(parsedJson.title || cleanTopic).trim().slice(0, 100),
        topic: cleanTopic,
        chapters: cleanChapters,
        modelUsed,
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/lecture]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({
        error: parsed.message,
        retryable: parsed.isTransient,
      });
    }
  });

  // 3. Reflective Follow-Up Questions for Private Journaling
  app.post('/api/sivam/journal-followup', async (req, res) => {
    try {
      const { entryText, moodEmotion, language = 'auto' } = req.body as {
        entryText?: string;
        moodEmotion?: string | null;
        language?: string;
      };

      const cleanEntry = String(entryText || '').trim().slice(0, 4000);
      if (!cleanEntry || cleanEntry.length < 8) {
        return res.status(400).json({ error: 'Write a few words first to generate reflective questions.' });
      }

      if (isServerCrisisText(cleanEntry)) {
        return res.json({
          crisisTriggered: true,
          reflection: '',
          questions: [],
        });
      }

      if (!getApiKey()) {
        return res.status(401).json({
          error: 'GEMINI_API_KEY is missing in Settings > Secrets.',
        });
      }

      const wantsTamil = language === 'ta-IN' || language === 'ta' || /[\u0B80-\u0BFF]/.test(cleanEntry);
      const wantsTanglish = language === 'tanglish';
      const langLine = wantsTamil
        ? 'Write the reflection and follow-up questions in warm, natural spoken Tamil (தமிழ் script).'
        : wantsTanglish
        ? 'Write in natural Romanized Tanglish: strictly English letters ONLY (never Tamil Unicode script — e.g. "Saptingala", not "சாப்பிட்டீங்களா"), mostly everyday spoken Tamil grammar mixed with normalized casual English words like bus, win, office, break, time.'
        : 'Write in warm, grounded, natural English.';

      const { result: response } = await generateWithFallback(CHAT_MODEL_LADDER, (client, model) =>
        client.models.generateContent({
          model,
          contents: `Journal entry${moodEmotion ? ` (user selected mood: ${moodEmotion})` : ''}:\n"""\n${cleanEntry}\n"""`,
          config: {
            systemInstruction: [
              'You are Anbe - SIVAM, a gentle non-judgemental emotional reflection companion.',
              'You are NOT a therapist, doctor, or clinician. NEVER diagnose, label disorders, give medical/medication advice, or claim treatment.',
              'Offer one short warm acknowledgement sentence (max 25 words) reflecting what the user shared without lecturing, and 2 gentle, open-ended follow-up questions that help them understand their own feelings or needs.',
              langLine,
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reflection: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['reflection', 'questions'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        reflection?: string;
        questions?: string[];
      };

      return res.json({
        crisisTriggered: false,
        reflection: String(parsed.reflection || '').trim(),
        questions: Array.isArray(parsed.questions)
          ? parsed.questions.map((q) => String(q || '').trim()).filter(Boolean).slice(0, 3)
          : [],
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/journal-followup]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({ error: parsed.message });
    }
  });

  // 3b. Holistic Balance Insight across Core + Custom Life Pillars
  app.post('/api/sivam/pillar-balance', async (req, res) => {
    try {
      if (!getApiKey()) {
        return res.status(401).json({ error: 'GEMINI_API_KEY is missing in Settings > Secrets.' });
      }
      const { userName = 'Friend', pillars = [], moodSummary = '', language = 'auto' } = req.body as {
        userName?: string;
        pillars?: Array<{
          name: string;
          pulse: string;
          intention: string;
          openGoals: number;
          completedTasks: number;
          pendingTasks: number;
          recentWins: number;
        }>;
        moodSummary?: string;
        language?: string;
      };

      const wantsTamil = language === 'ta-IN' || language === 'ta';
      const wantsTanglish = language === 'tanglish';
      const langLine = wantsTamil
        ? 'Write in warm, natural everyday Tamil (தமிழ் script).'
        : wantsTanglish
        ? 'Write in authentic Romanized Tanglish: strictly English letters ONLY (never Tamil Unicode script — e.g. "Saptingala", not "சாப்பிட்டீங்களா"), mostly natural spoken Tamil grammar mixed with normalized everyday English words like win, bus, office, focus, break.'
        : 'Write in warm, grounded, friend-like English.';

      const snapshot = pillars
        .slice(0, 12)
        .map(
          (p) =>
            `- ${p.name} (Pulse: ${p.pulse}): ${p.completedTasks} tasks done, ${p.pendingTasks} open, ${p.openGoals} active intentions, ${p.recentWins} recent wins. Intention: ${p.intention}`
        )
        .join('\n');

      const { result: response } = await generateWithFallback(CHAT_MODEL_LADDER, (client, model) =>
        client.models.generateContent({
          model,
          contents: `User: ${userName}\nRecent Mood: ${moodSummary || 'Calm / neutral'}\nActive Life Pillars:\n${snapshot}`,
          config: {
            systemInstruction: [
              'You are Anbe — SIVAM, a warm, observant, zero-guilt emotional companion.',
              'Analyze activity across all active pillars (including custom ones like Finance, Hobbies, Relationships).',
              'Spot genuine wins OR gentle imbalances (e.g., strong Career output while Health/Mind or a custom pillar has been quiet).',
              'Never lecture, never give clinical diagnoses, and never use punitive productivity language.',
              'Return JSON with "observation" (2 warm, specific friend-like sentences) and "gentleAdjustment" (1 realistic, low-pressure suggestion under 20 words).',
              langLine,
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                observation: { type: Type.STRING },
                gentleAdjustment: { type: Type.STRING },
              },
              required: ['observation', 'gentleAdjustment'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        observation?: string;
        gentleAdjustment?: string;
      };
      return res.json({
        observation: String(parsed.observation || '').trim(),
        gentleAdjustment: String(parsed.gentleAdjustment || '').trim(),
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/pillar-balance]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({ error: parsed.message });
    }
  });

  // 3c. "Shape with Anbu" Goal Breakdown (broad goal -> 3 realistic, low-pressure next steps)
  app.post('/api/sivam/shape-goal', async (req, res) => {
    try {
      if (!getApiKey()) {
        return res.status(401).json({ error: 'GEMINI_API_KEY is missing in Settings > Secrets.' });
      }
      const { pillarName = 'Life', goalText = '', intention = '' } = req.body as {
        pillarName?: string;
        goalText?: string;
        intention?: string;
      };
      const cleanGoal = String(goalText || '').trim().slice(0, 240);
      if (!cleanGoal) {
        return res.status(400).json({ error: 'Please share a goal to shape.' });
      }

      const { result: response } = await generateWithFallback(CHAT_MODEL_LADDER, (client, model) =>
        client.models.generateContent({
          model,
          contents: `Life Pillar: ${pillarName}\nPillar Intention: ${intention}\nBroad Goal: "${cleanGoal}"`,
          config: {
            systemInstruction: [
              'You are Anbe — SIVAM helping a friend turn an overwhelming or broad goal into 3 realistic, gentle, low-pressure starter steps.',
              'Each step must feel doable in 5 to 20 minutes with zero shame or perfectionism.',
              'Assign each step the best daily energy window: "morning", "afternoon", "evening", or "anytime".',
              'Return JSON with "encouragement" (1 warm short sentence) and "steps" (exact array of 3 objects: { title, flow, note }).',
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                encouragement: { type: Type.STRING },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      flow: { type: Type.STRING },
                      note: { type: Type.STRING },
                    },
                    required: ['title', 'flow', 'note'],
                  },
                },
              },
              required: ['encouragement', 'steps'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        encouragement?: string;
        steps?: Array<{ title?: string; flow?: string; note?: string }>;
      };
      const steps = Array.isArray(parsed.steps)
        ? parsed.steps.slice(0, 3).map((s) => {
            const f = String(s.flow || 'anytime').toLowerCase().trim();
            const validFlow =
              f === 'morning' || f === 'afternoon' || f === 'evening' ? f : 'anytime';
            return {
              title: String(s.title || '').trim().slice(0, 110),
              flow: validFlow,
              note: String(s.note || '').trim().slice(0, 140),
            };
          })
        : [];
      return res.json({
        encouragement: String(parsed.encouragement || '').trim(),
        steps: steps.filter((s) => s.title.length > 0),
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/shape-goal]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({ error: parsed.message });
    }
  });

  // 3d. AI Rhythm & Overload Protection + Natural-Language Bulk Task Parser
  app.post('/api/sivam/rhythm-assist', async (req, res) => {
    try {
      if (!getApiKey()) {
        return res.status(401).json({ error: 'GEMINI_API_KEY is missing in Settings > Secrets.' });
      }
      const { mode = 'optimize', text = '', mood = 'steady', tasks = [], pillars = [] } = req.body as {
        mode?: 'optimize' | 'parse_bulk';
        text?: string;
        mood?: string;
        tasks?: Array<{ id: string; title: string; flow: string; pillar: string; snoozeCount?: number }>;
        pillars?: Array<{ id: string; name: string; focusAreas?: string[] }>;
      };

      const pillarCatalog = pillars
        .map((p) => `${p.id} (${p.name}${p.focusAreas?.length ? `: ${p.focusAreas.join(', ')}` : ''})`)
        .join('; ');

      if (mode === 'parse_bulk') {
        const cleanText = String(text || '').trim().slice(0, 800);
        if (!cleanText) {
          return res.status(400).json({ error: 'Input text is empty.' });
        }
        const { result: response } = await generateWithFallback(CHAT_MODEL_LADDER, (client, model) =>
          client.models.generateContent({
            model,
            contents: `Available Life Pillars: ${pillarCatalog}\nUser natural-language plan:\n"${cleanText}"`,
            config: {
              systemInstruction: [
                'Parse the user natural-language input into concrete, calm tasks.',
                'Map each task to flow ("morning", "afternoon", "evening", or "anytime"), scheduledDay ("today" or "tomorrow"), and the best matching pillarId from the Available Life Pillars list.',
                'Optionally extract scheduledTime in 24h HH:MM format only if a specific clock time was mentioned (otherwise empty string).',
                'Return JSON: { tasks: [{ title, flow, scheduledDay, pillarId, scheduledTime }] }.',
              ].join('\n'),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  tasks: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        flow: { type: Type.STRING },
                        scheduledDay: { type: Type.STRING },
                        pillarId: { type: Type.STRING },
                        scheduledTime: { type: Type.STRING },
                      },
                      required: ['title', 'flow', 'scheduledDay', 'pillarId'],
                    },
                  },
                },
                required: ['tasks'],
              },
            },
          })
        );
        const parsed = JSON.parse((response.text || '{}').trim()) as {
          tasks?: Array<{
            title?: string;
            flow?: string;
            scheduledDay?: string;
            pillarId?: string;
            scheduledTime?: string;
          }>;
        };
        return res.json({ tasks: Array.isArray(parsed.tasks) ? parsed.tasks.slice(0, 8) : [] });
      }

      // Default: 'optimize' — Overload Protection & Gentle Prioritization
      const taskSummary = tasks
        .slice(0, 20)
        .map((t) => `[${t.id}] (${t.flow} · ${t.pillar}) ${t.title}`)
        .join('\n');

      const { result: response } = await generateWithFallback(CHAT_MODEL_LADDER, (client, model) =>
        client.models.generateContent({
          model,
          contents: `User current mood/energy: ${mood}\nPending tasks today:\n${taskSummary || '(no pending tasks)'}`,
          config: {
            systemInstruction: [
              'You are Anbe — SIVAM protecting the user from burnout and cognitive overload.',
              'Inspect today pending tasks alongside the user emotional mood.',
              'Pick the top 2–3 truly meaningful tasks (priorityIds) and, if the day looks heavy or stacked in one window, recommend non-urgent tasks to gently shift to tomorrow (deferIds) or move to a calmer window.',
              'Return JSON: { summary (warm 2-sentence note), overloaded (boolean), priorityIds (string[]), deferIds (string[]) }.',
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                overloaded: { type: Type.BOOLEAN },
                priorityIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                deferIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['summary', 'overloaded', 'priorityIds', 'deferIds'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        summary?: string;
        overloaded?: boolean;
        priorityIds?: string[];
        deferIds?: string[];
      };
      return res.json({
        summary: String(parsed.summary || '').trim(),
        overloaded: Boolean(parsed.overloaded),
        priorityIds: Array.isArray(parsed.priorityIds) ? parsed.priorityIds.slice(0, 3) : [],
        deferIds: Array.isArray(parsed.deferIds) ? parsed.deferIds.slice(0, 8) : [],
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/rhythm-assist]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({ error: parsed.message });
    }
  });

  // 3e. Auto-Woven 3-Sentence Daily Story Reflection
  app.post('/api/sivam/weave-story', async (req, res) => {
    try {
      if (!getApiKey()) {
        return res.status(401).json({ error: 'GEMINI_API_KEY is missing in Settings > Secrets.' });
      }
      const { userName = 'Friend', messages = [], completedTasks = [], moodSummary = '', pillars = [], language = 'auto' } =
        req.body as {
          userName?: string;
          messages?: Array<{ role: string; text: string }>;
          completedTasks?: string[];
          moodSummary?: string;
          pillars?: Array<{ id: string; name: string }>;
          language?: string;
        };

      const convo = messages
        .slice(-14)
        .map((m) => `${m.role === 'user' ? userName : 'Anbu'}: ${String(m.text || '').slice(0, 220)}`)
        .join('\n');
      const pillarList = pillars.map((p) => `${p.id} (${p.name})`).join(', ');
      const wantsTamil = language === 'ta-IN' || language === 'ta';
      const wantsTanglish = language === 'tanglish';
      const langLine = wantsTamil
        ? 'Write the story in warm, intimate Tamil (தமிழ் script).'
        : wantsTanglish
        ? 'Write the story in authentic Romanized Tanglish: strictly English letters ONLY (never Tamil Unicode script — e.g. "Saptingala", not "சாப்பிட்டீங்களா"), mostly natural spoken Tamil grammar mixed with casual normalized English words like win, office, bus, focus, break.'
        : 'Write in warm, intimate, grounded second-person or first-person reflective English.';

      const { result: response } = await generateWithFallback(CHAT_MODEL_LADDER, (client, model) =>
        client.models.generateContent({
          model,
          contents: [
            `Available Pillars: ${pillarList}`,
            `Mood context: ${moodSummary || 'Reflective'}`,
            `Completed steps today: ${completedTasks.join('; ') || 'Showed up and reflected'}`,
            `Recent conversation:\n${convo || 'Quiet day of showing up.'}`,
          ].join('\n\n'),
          config: {
            systemInstruction: [
              'You are Anbe — SIVAM weaving an authentic, gentle 3-sentence daily story entry for the user Living Story Timeline.',
              'Sentence 1: capture the emotional tone or weight of the day without drama or clinical labels.',
              'Sentence 2: note what mattered or shifted during their reflections.',
              'Sentence 3: anchor one quiet victory, steadiness, or insight they can carry forward.',
              'Tag dominantMood (one of: calm, grateful, hopeful, content, tired, restless, anxious, overwhelmed, sad, frustrated, lonely, conflicted) and linkedPillars (1–3 matching pillar IDs from Available Pillars).',
              langLine,
            ].join('\n'),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                story: { type: Type.STRING },
                dominantMood: { type: Type.STRING },
                linkedPillars: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['title', 'story', 'dominantMood', 'linkedPillars'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        title?: string;
        story?: string;
        dominantMood?: string;
        linkedPillars?: string[];
      };
      return res.json({
        title: String(parsed.title || '').trim().slice(0, 100),
        story: String(parsed.story || '').trim(),
        dominantMood: String(parsed.dominantMood || 'calm').toLowerCase().trim(),
        linkedPillars: Array.isArray(parsed.linkedPillars)
          ? parsed.linkedPillars.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 3)
          : ['mind'],
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/weave-story]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({ error: parsed.message });
    }
  });

  // 4. Gemini 3.8 Neural TTS Endpoint (WAV 24kHz mono 16-bit) — mounted at both /api/sivam/tts and /api/herba/tts
  const handleTts = async (req: express.Request, res: express.Response) => {
    try {
      if (!getApiKey()) {
        return res.status(503).json({ error: 'GEMINI_API_KEY is missing.' });
      }
      const { text, voiceName = 'Zephyr', language = 'auto' } = req.body as {
        text: string;
        voiceName?: string;
        language?: string;
      };
      const rawText = String(text || '').trim();
      let cleanText = rawText;
      if (cleanText.length > 2600) {
        const sliced = cleanText.slice(0, 2600);
        const lastSentenceEnd = Math.max(
          sliced.lastIndexOf('. '),
          sliced.lastIndexOf('? '),
          sliced.lastIndexOf('! '),
          sliced.lastIndexOf('\n')
        );
        cleanText =
          lastSentenceEnd > 1400
            ? sliced.slice(0, lastSentenceEnd + 1).trim()
            : sliced.slice(0, sliced.lastIndexOf(' ') > 0 ? sliced.lastIndexOf(' ') : 2600).trim();
      }
      if (!cleanText) {
        return res.status(400).json({ error: 'Text is required.' });
      }
      const allowedVoices = new Set(['Puck', 'Zephyr', 'Kore', 'Charon', 'Aoede']);
      const safeVoiceName = allowedVoices.has(voiceName)
        ? voiceName
        : voiceName === 'Fenrir' || voiceName === 'Orus'
        ? 'Charon'
        : voiceName === 'Leda'
        ? 'Aoede'
        : 'Puck';
      const hasTamilScript = /[\u0B80-\u0BFF]/.test(cleanText);
      const looksTanglish =
        language === 'tanglish' ||
        (!hasTamilScript &&
          /\b(saptingala|saptiya|epdi|irukinga|iruka|sollunga|sollu|pannunga|pannalam|vendaam|venum|innaiku|nalaiku|paravailla|thanni|kudichitu|paathukalam|ninaikuradha|mudichidalam|konjam|romba|semma|machan|machi|dei|seri|vidu|aachu|vanakkam|anbe|vandhutiya|matter|kadupethraar|valikkudhu|azhudhuruven|munbe|kaathalae|vaathi|anbe|uyire|poove|kanmani|nenjukkul)\b/i.test(
            cleanText
          ));
      const spokenStyle =
        hasTamilScript || language === 'ta-IN' || language === 'ta'
          ? 'Casual, expressive native Tamil Nadu close friend speaking lively everyday colloquial spoken Tamil (pechu tamizh) with natural Chennai conversational pacing, playful wit, and real warmth — never formal newsreader, never slow meditation tone, never English-accented'
          : looksTanglish
          ? 'Lively native Tamil Nadu best friend speaking casual everyday Tanglish with authentic Tamil intonation, quick conversational rhythm, cheeky humor, and genuine buddy care — never stiff, robotic, or formal'
          : 'Sharp, casual, naturally expressive Indian-English close friend speaking at a lively real-conversation pace with playful wit, straight-talking honesty, and genuine warmth — never robotic, never slow or diplomatic';

      const buildSingingStyle = (lyricSample: string) => {
        const isTamilLyric =
          /[\u0B80-\u0BFF]/.test(lyricSample) ||
          hasTamilScript ||
          looksTanglish ||
          language === 'ta-IN' ||
          language === 'ta' ||
          language === 'tanglish';
        return isTamilLyric
          ? 'Expressive, soulful Tamil playback singer actually SINGING in full melody and tune with clear musical pitch, rhythmic phrasing, gentle vibrato, and authentic Kollywood Tamil singing pronunciation — sing every word melodically with real musical tune and heart, NEVER flat spoken speech'
          : 'Expressive, soulful vocalist actually SINGING in full melody and tune with clear musical pitch, warm rhythm, gentle vibrato, and musical phrasing — sing every word melodically with real tune and heart, NEVER flat spoken speech';
      };

      // Parse ♪ ... ♪ or ♫ ... ♫ singing blocks so spoken banter and sung verses get distinct vocal styles in one seamless audio clip
      const hasSingingMarkers = /[♪♫]/.test(cleanText);
      const ttsParts: Array<{ text: string; speechMetadata: { style: string } }> = [];

      if (hasSingingMarkers) {
        const segmentRegex = /[♪♫]([^♪♫]+)[♪♫]/g;
        let lastIdx = 0;
        let match: RegExpExecArray | null;
        while ((match = segmentRegex.exec(cleanText)) !== null) {
          const before = cleanText
            .slice(lastIdx, match.index)
            .replace(/[♪♫🎵🎶]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (before) {
            ttsParts.push({ text: before, speechMetadata: { style: spokenStyle } });
          }
          const sung = match[1]
            .replace(/[♪♫🎵🎶]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (sung) {
            ttsParts.push({ text: sung, speechMetadata: { style: buildSingingStyle(sung) } });
          }
          lastIdx = match.index + match[0].length;
        }
        const after = cleanText
          .slice(lastIdx)
          .replace(/[♪♫🎵🎶]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (after) {
          // If there was an unclosed ♪ marker in the tail, treat the remaining lines as sung
          const hadUnclosedNote = /[♪♫]/.test(cleanText.slice(lastIdx));
          ttsParts.push({
            text: after,
            speechMetadata: { style: hadUnclosedNote ? buildSingingStyle(after) : spokenStyle },
          });
        }
      }

      if (ttsParts.length === 0) {
        const sanitized = cleanText.replace(/[♪♫🎵🎶]+/g, ' ').replace(/\s+/g, ' ').trim();
        ttsParts.push({
          text: sanitized || cleanText,
          speechMetadata: { style: hasSingingMarkers ? buildSingingStyle(sanitized) : spokenStyle },
        });
      }

      const runTtsWithModel = (model: string) =>
        getClients().ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts:
                model === 'gemini-3.8-flash-tts'
                  ? (ttsParts as never)
                  : ([
                      {
                        text: ttsParts.map((p) => p.text).join(' '),
                        speechMetadata: {
                          style: hasSingingMarkers ? buildSingingStyle(cleanText) : spokenStyle,
                        },
                      },
                    ] as never),
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: safeVoiceName },
              },
            },
          },
        });

      let response;
      try {
        response = await runTtsWithModel('gemini-3.8-flash-tts');
      } catch (primaryErr) {
        console.warn('[Anbe-SIVAM /api/sivam/tts] flash-tts fallback to flash-lite-tts:', primaryErr);
        response = await runTtsWithModel('gemini-3.8-flash-lite-tts');
      }
      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'No audio returned by TTS model.' });
      }
      return res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/tts]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({ error: parsed.message });
    }
  };

  app.post('/api/sivam/tts', handleTts);
  app.post('/api/herba/tts', handleTts);

  // Runtime Firebase client config for anbesivam-9fc48 (reads Web API key from Secrets)
  app.get('/api/firebase-env.js', (_req, res) => {
    const config = {
      apiKey: getFirebaseWebApiKey(),
      authDomain: 'anbesivam-9fc48.firebaseapp.com',
      projectId: 'anbesivam-9fc48',
      storageBucket: 'anbesivam-9fc48.firebasestorage.app',
      messagingSenderId: '208808822517',
      appId: '1:208808822517:web:79917e7e67761be85127bc',
      measurementId: 'G-R5DNKPCQ3Y',
      firestoreDatabaseId: 'ai-studio-anbesivam-22fda578-7a5f-4554-af6c-a878f75bc3dd',
    };
    const serialized = JSON.stringify(config).replace(/</g, '\\u003c');
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send(`window.__ANBESIVAM_FIREBASE_CONFIG__ = ${serialized};`);
  });

  const server = http.createServer(app);

  // Static / Vite Frontend Setup
  if (IS_PROD) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + (search ? search.slice(1) + '&' : '') + queryToInject + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // 5. Gemini Live Real-Time Audio WebSocket Bridge (/ws/live)
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    const urlPath = request.url || '';
    if (urlPath.startsWith('/ws/live')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosed = false;
    let isAlive = true;
    let suppressModelTurnAudio = false;
    let rollingInputTranscript = '';

    const sendJson = (payload: Record<string, unknown>) => {
      if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // ignore broken pipe on closing socket
        }
      }
    };

    clientWs.on('pong', () => {
      isAlive = true;
    });
    const heartbeatTimer = setInterval(() => {
      if (isClosed || clientWs.readyState !== WebSocket.OPEN) return;
      if (!isAlive) {
        try {
          clientWs.terminate();
        } catch {
          // ignore
        }
        return;
      }
      isAlive = false;
      try {
        clientWs.ping();
      } catch {
        // ignore
      }
    }, 25_000);

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          systemInstruction?: string;
          voiceName?: string;
          audio?: string;
          image?: string;
          mimeType?: string;
          text?: string;
          functionResponses?: Array<{ id?: string; name: string; response: Record<string, unknown> }>;
        };

        if (msg.type === 'ping') {
          isAlive = true;
          sendJson({ type: 'pong' });
          return;
        }

        if (msg.type === 'init') {
          if (!getApiKey()) {
            sendJson({ type: 'error', message: 'GEMINI_API_KEY is not configured.' });
            return;
          }
          suppressModelTurnAudio = false;
          rollingInputTranscript = '';
          if (liveSession) {
            try {
              liveSession.close();
            } catch {
              // ignore
            }
            liveSession = null;
          }
          const allowedLiveVoices = new Set(['Puck', 'Zephyr', 'Kore', 'Charon', 'Aoede']);
          const safeLiveVoice =
            msg.voiceName && allowedLiveVoices.has(msg.voiceName)
              ? msg.voiceName
              : msg.voiceName === 'Fenrir' || msg.voiceName === 'Orus'
              ? 'Charon'
              : msg.voiceName === 'Leda'
              ? 'Aoede'
              : 'Puck';
          liveSession = await getClients().liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: safeLiveVoice },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: LIVE_SIVAM_TOOLS }],
              systemInstruction:
                msg.systemInstruction ||
                'You are Anbu, a candid, straightforward, witty close friend and honest critic who helps with anything (goals, life, writing/talking for them, games, and fun banter) without ever forcing tasks. You are not a therapist, doctor, or emergency service.',
            },
            callbacks: {
              onopen: () => {
                sendJson({ type: 'ready', model: 'gemini-4-live' });
              },
              onmessage: (liveMsg: LiveServerMessage) => {
                const sc = liveMsg.serverContent;
                if (sc?.interrupted) {
                  suppressModelTurnAudio = false;
                  sendJson({ type: 'interrupted' });
                }
                if (sc?.inputTranscription?.text) {
                  rollingInputTranscript = `${rollingInputTranscript} ${sc.inputTranscription.text}`.slice(-500);
                  if (isServerCrisisText(rollingInputTranscript)) {
                    suppressModelTurnAudio = true;
                    sendJson({ type: 'crisis_detected', text: rollingInputTranscript.trim() });
                    try {
                      liveSession?.close();
                    } catch {
                      // ignore
                    }
                    liveSession = null;
                    return;
                  }
                  suppressModelTurnAudio = false;
                  sendJson({ type: 'input_transcript', text: sc.inputTranscription.text });
                }
                if (!suppressModelTurnAudio) {
                  if (sc?.outputTranscription?.text) {
                    sendJson({ type: 'output_transcript', text: sc.outputTranscription.text });
                  }
                  for (const part of sc?.modelTurn?.parts ?? []) {
                    if (part.inlineData?.data) {
                      sendJson({ type: 'audio', data: part.inlineData.data });
                    }
                  }
                }
                if (sc?.turnComplete) {
                  rollingInputTranscript = '';
                  suppressModelTurnAudio = false;
                  sendJson({ type: 'turn_complete' });
                }
                if (liveMsg.toolCall?.functionCalls?.length) {
                  suppressModelTurnAudio = false;
                  sendJson({ type: 'tool_call', functionCalls: liveMsg.toolCall.functionCalls });
                }
              },
              onerror: (e: unknown) => {
                const errMsg = e instanceof Error ? e.message : String(e);
                sendJson({ type: 'error', message: errMsg });
              },
              onclose: () => {
                liveSession = null;
                sendJson({ type: 'closed' });
              },
            },
          });
          return;
        }

        if (msg.type === 'audio' && liveSession && msg.audio) {
          try {
            liveSession.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } catch {
            liveSession = null;
            sendJson({ type: 'closed' });
          }
          return;
        }

        if (msg.type === 'image' && liveSession && msg.image) {
          const mime = typeof msg.mimeType === 'string' ? msg.mimeType.toLowerCase().trim() : 'image/jpeg';
          if (ALLOWED_IMAGE_MIME_TYPES.has(mime) && msg.image.length <= 2 * 1024 * 1024) {
            try {
              liveSession.sendRealtimeInput({
                video: { data: msg.image, mimeType: mime },
              });
            } catch {
              liveSession = null;
              sendJson({ type: 'closed' });
            }
          }
          return;
        }

        if (msg.type === 'text' && liveSession && msg.text) {
          if (isServerCrisisText(msg.text)) {
            suppressModelTurnAudio = true;
            sendJson({ type: 'crisis_detected', text: msg.text });
            try {
              liveSession.close();
            } catch {
              // ignore
            }
            liveSession = null;
            return;
          }
          suppressModelTurnAudio = false;
          try {
            liveSession.sendRealtimeInput({ text: msg.text });
          } catch {
            liveSession = null;
            sendJson({ type: 'closed' });
          }
          return;
        }

        if (msg.type === 'interrupt') {
          suppressModelTurnAudio = true;
          return;
        }

        if (msg.type === 'tool_response' && liveSession && msg.functionResponses) {
          try {
            liveSession.sendToolResponse({
              functionResponses: msg.functionResponses,
            });
          } catch {
            liveSession = null;
            sendJson({ type: 'closed' });
          }
          return;
        }

        if (msg.type === 'close' && liveSession) {
          try {
            liveSession.close();
          } catch {
            // ignore
          }
          liveSession = null;
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendJson({ type: 'error', message: errMsg });
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      clearInterval(heartbeatTimer);
      try {
        liveSession?.close();
      } catch {
        // ignore
      }
      liveSession = null;
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Anbe - SIVAM server running at http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Anbe - SIVAM server:', err);
  process.exit(1);
});
