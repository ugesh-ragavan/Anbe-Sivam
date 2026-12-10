import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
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
    name: 'log_mood_checkin',
    description:
      'Record a daily mood check-in for the user with their chosen emotion, intensity (1 to 10), and optional brief note. Call whenever the user shares how they are feeling and wants to log or check in their mood.',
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
      'Save a private reflection or journal entry into the user private Journal with an optional title, mood emotion, and 1-2 gentle reflective follow-up questions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short warm title summarizing the journal reflection.',
        },
        content: {
          type: Type.STRING,
          description: 'The user journal reflection text.',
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
          description: '1 or 2 gentle, non-judgemental open-ended reflection questions.',
        },
      },
      required: ['content'],
    },
  },
  {
    name: 'offer_small_next_step',
    description:
      'Offer ONE small, practical, low-pressure next step card to the user as Step 4 of the SIVAM support loop so the user can accept, edit/change, skip, complete, save, or delete it. Only call after reflecting clearly and asking permission or when the user asks for a next step.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short, clear, concrete action title (under 80 characters), e.g., "Take 3 slow exhales before replying" or "Write down the 2 main points you want to say".',
        },
        detail: {
          type: Type.STRING,
          description: 'Brief 1-2 sentence gentle explanation of how to do this small step in under 5 minutes.',
        },
        exercise_id: {
          type: Type.STRING,
          description:
            'Optional matching coping exercise id if this step pairs with one of the 8 guided practices (grounding-54321, breathing-446, mindfulness-body-anchor, reframing-catch-check-change, self-compassion-pause, problem-solving-control, sleep-wind-down, one-small-step).',
        },
      },
      required: ['title', 'detail'],
    },
  },
  {
    name: 'start_coping_exercise',
    description:
      'Switch to Practice Mode and launch one of the 8 structured, clinician-reviewed coping exercises. Always ask permission or confirm interest before starting unless the user explicitly requested the exercise.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        exercise_query: {
          type: Type.STRING,
          description:
            'Exercise id or category: grounding-54321 (grounding), breathing-446 (breathing), mindfulness-body-anchor (mindfulness), reframing-catch-check-change (thought reframing), self-compassion-pause (self-compassion), problem-solving-control (problem solving), sleep-wind-down (sleep preparation), or one-small-step (one small step planning).',
        },
      },
      required: ['exercise_query'],
    },
  },
  {
    name: 'switch_companion_mode',
    description:
      'Switch between Reflect Mode (warm listening and journaling) and Practice Mode (guided structured coping exercises).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description: 'Either "reflect" or "practice".',
        },
      },
      required: ['mode'],
    },
  },
  {
    name: 'save_user_memory',
    description:
      'Save a brief preference, coping style, boundary, or personal context note into user-controlled memory ONLY when the user asks you to remember it or shares a lasting preference. Respects the user memory toggle.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        note: {
          type: Type.STRING,
          description: 'Concise, respectful memory note (max 240 chars).',
        },
        category: {
          type: Type.STRING,
          description: 'One of: preference, boundary, coping, context.',
        },
      },
      required: ['note'],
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
    name: 'get_personal_progress_summary',
    description:
      'Retrieve a strictly factual summary of the user own logged mood check-ins, journal entries, and completed coping exercises. Never use this to diagnose or make clinical claims.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: {
          type: Type.NUMBER,
          description: 'Number of recent days to summarize (default 14).',
        },
      },
    },
  },
  {
    name: 'add_rhythm_task',
    description:
      'Autonomously capture a task, reminder, or daily habit mentioned by the user in natural conversation (e.g., "Remind me to call the bank tomorrow at 10 AM") into Rhythm & Tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Clear, concise task or reminder title (under 100 chars).',
        },
        flow: {
          type: Type.STRING,
          description: 'Best energy window: morning, afternoon, evening, or anytime.',
        },
        pillar: {
          type: Type.STRING,
          description: 'Matching Life Pillar ID or name: career, health, mind, or any custom pillar created by the user.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_life_pillar_focus',
    description:
      'Autonomously log a goal or focus intention under any of the user active Life Pillars (career, health, mind, or any custom pillar like finance, hobbies, relationships) when the user expresses a broader intention.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        pillar: {
          type: Type.STRING,
          description: 'Pillar ID or name (e.g. career, health, mind, finance, hobbies).',
        },
        focus: {
          type: Type.STRING,
          description: 'Brief, encouraging focus goal statement (under 110 chars).',
        },
      },
      required: ['pillar', 'focus'],
    },
  },
  {
    name: 'navigate_to_section',
    description:
      'Open a specific section of Anbe - SIVAM hands-free: home, pillars, rhythm, journal, progress, exercises, privacy, settings, or help.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        section: {
          type: Type.STRING,
          description: 'One of: home, pillars, rhythm, journal, progress, exercises, privacy, settings, help.',
        },
      },
      required: ['section'],
    },
  },
  {
    name: 'update_companion_settings',
    description:
      'Update user preferences hands-free: speech language (auto, en-US, en-IN, ta-IN), voice name (Zephyr, Aoede, Kore, Puck, Charon, Fenrir), avatar style (sivam_rive, sivam_curly, minimal_boy, handsome_boy, cute_robot, holo_blob), spoken replies on/off, or memory enabled on/off.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        speech_language: { type: Type.STRING, description: 'auto, ta-IN, en-IN, or en-US.' },
        voice_name: { type: Type.STRING, description: 'Zephyr, Aoede, Kore, Puck, Charon, or Fenrir.' },
        avatar_style: {
          type: Type.STRING,
          description: 'sivam_rive, sivam_curly, minimal_boy, handsome_boy, cute_robot, or holo_blob.',
        },
        speak_responses: { type: Type.BOOLEAN },
        memory_enabled: { type: Type.BOOLEAN },
      },
    },
  },
];

const CHAT_MODEL_LADDER = ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
const HEALTH_MODEL_LADDER = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'];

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

      const wantsTamil = language === 'ta-IN' || /[\u0B80-\u0BFF]/.test(cleanEntry);
      const langLine = wantsTamil
        ? 'Write the reflection and follow-up questions in warm, natural spoken Tamil (தமிழ் script).'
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
        ? 'Write in warm, natural Tanglish (friendly Tamil + English blend).'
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
      const langLine = wantsTamil
        ? 'Write the story in warm, intimate Tamil (தமிழ் script).'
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
      const hasTamilScript = /[\u0B80-\u0BFF]/.test(cleanText);
      const speechStyle =
        hasTamilScript || language === 'ta-IN'
          ? 'Warm, calm, compassionate native Tamil speaker from Tamil Nadu speaking gentle, unhurried conversational Tamil without judgement'
          : language === 'en-IN'
          ? 'Warm, gentle, calm Indian English supportive companion with unhurried pacing and reassuring tone'
          : 'Warm, calm, unhurried, empathetic mindfulness companion with gentle and grounded vocal pacing';

      const response = await getClients().ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: speechStyle,
                },
              } as never,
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
          liveSession = await getClients().liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: msg.voiceName || 'Zephyr' },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: SIVAM_TOOLS }],
              systemInstruction:
                msg.systemInstruction ||
                'You are Anbe - SIVAM, a calm, warm AI emotional-support companion. You are not a therapist, doctor, or emergency service.',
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
