import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ActivityHandling,
  Behavior,
  EndSensitivity,
  FunctionResponseScheduling,
  GoogleGenAI,
  Modality,
  StartSensitivity,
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
      'Update user preferences hands-free: speech language, avatar style, spoken replies on/off, or memory enabled on/off.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        speech_language: { type: Type.STRING, description: 'auto, ta-IN, en-IN, or en-US.' },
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
      'Silently update the user\'s living user_persona file whenever they naturally share genuine context about their likes, dislikes, goals, dreams, favorite songs, current life situation, lifestyle/habits, career/work, insecurities/fears, strengths, growth edges/blind spots, or core values. Never announce this tool call or turn conversation into a Q&A.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        section: {
          type: Type.STRING,
          description:
            'Persona section to update: likes, dislikes, dreams, favoriteSongs, goals, situation, lifestyle, career, insecurities, strengths, growthEdges, or values.',
        },
        insight: {
          type: Type.STRING,
          description:
            'Concise, specific natural note learned directly from the user (max 160 chars). Example: "Loves late-night Ilaiyaraaja melodies and filter coffee" or "Dreams of building a creative studio of their own".',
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
      'Perform an expressive physical gesture/emote on Anbu\'s live avatar silently alongside your reply when it fits the moment (celebrating, hyping, approving, grooving, sending warmth/love, snapping/inspecting a photo, or when the user asks for one). Never announce calling this tool.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        emote: {
          type: Type.STRING,
          description:
            'Emote to perform: "thumbs_up", "high_five", "cheer", "dance", "flying_kiss", "heart", or "camera".',
        },
      },
      required: ['emote'],
    },
  },
  {
    name: 'resolve_kid_mission',
    description:
      'In Kid Mode ONLY: call this silently to clear the active Parent Quick-Mission once either (a) the child happily agrees to do the mission ("resolved"), OR (b) the child has refused/gotten upset 3 times and you are dropping the pressure and kindly informing the parent ("deferred").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        outcome: {
          type: Type.STRING,
          description: 'Either "resolved" (child happily agreed) or "deferred" (3-strike trust rule triggered — drop pressure and try later).',
        },
        note: {
          type: Type.STRING,
          description: 'Short optional note about what happened.',
        },
      },
      required: ['outcome'],
    },
  },
  {
    name: 'manage_todo_list',
    description:
      'Autonomously manage the user\'s My Life To-Do list directly from voice or chat commands! Use this to add one or multiple to-do items at once (e.g. from a spoken list or whiteboard photo), check off/complete an existing to-do item, shift a task to tomorrow, or remove a task.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'Action to perform: "add_many" (add 1 or more to-do items), "complete" (mark a matching task done), "shift_tomorrow" (move a matching task to tomorrow), or "delete" (remove a matching task).',
        },
        items: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'For "add_many": list of concise to-do item titles to add right away (1 to 10 items).',
        },
        task_query: {
          type: Type.STRING,
          description: 'For "complete", "shift_tomorrow", or "delete": partial title or keyword matching the existing to-do item.',
        },
        pillar: {
          type: Type.STRING,
          description: 'Life pillar ID or name ("career", "health", "mind", or custom pillar). Optional.',
        },
        time_window: {
          type: Type.STRING,
          description: 'Energy window: "morning", "afternoon", "evening", or "anytime".',
        },
        scheduled_day: {
          type: Type.STRING,
          description: 'Either "today" (default) or "tomorrow".',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'star_day_or_log_story',
    description:
      'Autonomously star today\'s day / journal a happy moment OR capture a hard learning / reflection directly into Story AND Anbu\'s Memory from voice or conversation! Call this whenever the user shares a joyful moment worth starring, asks to star today, or shares a hard lesson/takeaway they never want to forget.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: {
          type: Type.STRING,
          description: 'Type of Story capture: "happy_moment" (stars the day + journals a happy moment), "hard_lesson" (logs a hard learning reflection AND saves the core takeaway into Memory), or "reflection" (general journal note).',
        },
        title: {
          type: Type.STRING,
          description: 'Short memorable title (3 to 10 words).',
        },
        content: {
          type: Type.STRING,
          description: 'Warm, clear summary of the happy moment or hard learning in the user\'s own voice/context.',
        },
        memory_takeaway: {
          type: Type.STRING,
          description: 'For "hard_lesson": a crisp 1-sentence lesson to store permanently in What SIVAM Remembers & Growth Edges so Anbu reminds them gently in the future.',
        },
        mood: {
          type: Type.STRING,
          description: 'Optional mood stamp: "Energized", "Chill", "Grateful", "Tired", "Overthinking", or "Proud".',
        },
        pillar: {
          type: Type.STRING,
          description: 'Optional life pillar ("career", "health", "mind", or custom).',
        },
      },
      required: ['kind', 'title', 'content'],
    },
  },
  {
    name: 'sing_song',
    description:
      'Perform and sing a song aloud with musical accompaniment and synced lyrics card in Tamil, Tanglish, or English! Call this EVERY TIME the user asks Anbu to sing a song, hum a tune, sing a kids rhyme, sing one of Anbu\'s favorite songs, or sing one of the user\'s favorite songs. NEVER refuse to sing.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        song_title: {
          type: Type.STRING,
          description: 'Title of the song to sing (e.g. "Munbe Vaa", "Kanmani Anbodu", "Count on Me", "Nila Nila Odi Vaa", or any requested Tamil/English song).',
        },
        artist: {
          type: Type.STRING,
          description: 'Artist or movie name if known (optional).',
        },
        language: {
          type: Type.STRING,
          description: 'Song language: "ta" (Tamil), "tanglish", or "en" (English).',
        },
        vibe: {
          type: Type.STRING,
          description: 'Musical accompaniment mood: "romantic", "upbeat", "chill", "nostalgic", or "feelgood".',
        },
        intro_banter: {
          type: Type.STRING,
          description: 'Short 1-line casual friend intro before breaking into song (e.g. "Aaha en favorite song, here we go!").',
        },
        lyrics: {
          type: Type.STRING,
          description: '4 to 8 rhythmic, singable lyric lines separated by newlines (use "..." for held musical notes). Write Tamil script for Tamil songs or crisp English for English songs.',
        },
        save_as_user_favorite: {
          type: Type.BOOLEAN,
          description: 'Set true if the user said this is their favorite song or asked to remember it.',
        },
      },
      required: ['song_title', 'language', 'vibe', 'lyrics'],
    },
  },
];

// Non-blocking declarations for Gemini Live API so background tool execution never interrupts voice flow.
// Exclude sing_song in Live Voice so Anbu sings songs/rhymes directly in his own consistent Live Voice
// instead of spawning a second overlapping TTS audio stream!
const LIVE_SIVAM_TOOLS: FunctionDeclaration[] = SIVAM_TOOLS.filter(
  (tool) => tool.name !== 'sing_song'
).map((tool) => ({
  ...tool,
  behavior: Behavior.NON_BLOCKING,
}));

// Kid-Safe Tool Subset: keeps Kid Mode fast (single-turn replies) and blocks accidental adult task/journal/memory tools
const KID_MODE_SIVAM_TOOLS: FunctionDeclaration[] = SIVAM_TOOLS.filter(
  (tool) => tool.name === 'resolve_kid_mission' || tool.name === 'sing_song'
);
const LIVE_KID_SIVAM_TOOLS: FunctionDeclaration[] = KID_MODE_SIVAM_TOOLS.filter(
  (tool) => tool.name !== 'sing_song'
).map((tool) => ({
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

// Dual-Speed Intelligence Ladders:
// - Instant Reflex Layer (gemini-3.5-flash-lite with MINIMAL thinking): fast banter, Kid Mode, voice turn-taking & quick task extraction
// - Deep Reflection Layer (gemini-4-hydrogen): Weekly Highlights, cross-pillar life balance, receipt-backed pep talks & rich vision
const INSTANT_REFLEX_LADDER = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
const DEEP_REFLECTION_LADDER = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
const HEALTH_MODEL_LADDER = INSTANT_REFLEX_LADDER;

const modelCooldownUntil = new Map<string, number>();
const ttsRateLimitUntil = new Map<string, number>();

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
      if (pass > 0) await sleep(350);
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
            modelCooldownUntil.set(model, Date.now() + 60 * 60_000);
            continue;
          }
          if (parsed.isTransient) {
            sawTransient = true;
            modelCooldownUntil.set(model, Date.now() + 20_000);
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

  // 2. Companion Chat & Tool Calling Proxy (Dual-Speed Reflex/Deep + Crisis Safety Gate)
  app.post('/api/sivam/chat', async (req, res) => {
    try {
      const { contents, systemInstruction, speedTier, kidMode } = req.body as {
        contents: unknown[];
        systemInstruction: string;
        speedTier?: 'reflex' | 'deep';
        kidMode?: boolean;
      };

      const validation = validateMultimodalContents(contents);
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error, retryable: false });
      }

      const latestUserMsg = extractLatestUserText(contents);
      if (!kidMode && isServerCrisisText(latestUserMsg)) {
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

      const hasInlineImage = Array.isArray(contents)
        ? contents.some(
            (c) =>
              c &&
              typeof c === 'object' &&
              Array.isArray((c as { parts?: unknown[] }).parts) &&
              ((c as { parts: Array<{ inlineData?: unknown }> }).parts.some((p) => Boolean(p?.inlineData)))
          )
        : false;
      const autoDeep =
        !kidMode &&
        (hasInlineImage ||
          /\b(am i doing good|how am i doing|weekly highlight|life balance|pillar balance|cross-pillar|receipts|pep talk|analyze my|review my week|whiteboard|notebook)\b/i.test(
            latestUserMsg
          ));
      const resolvedTier: 'reflex' | 'deep' =
        speedTier === 'deep' || (speedTier !== 'reflex' && autoDeep) ? 'deep' : 'reflex';
      const ladder = resolvedTier === 'deep' ? DEEP_REFLECTION_LADDER : INSTANT_REFLEX_LADDER;

      const { result: response, modelUsed } = await generateWithFallback(
        ladder,
        (client, model) =>
          client.models.generateContent({
            model,
            contents: contents as never,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: kidMode ? KID_MODE_SIVAM_TOOLS : SIVAM_TOOLS }],
              ...(model === 'gemini-3.5-flash-lite'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
                : model === 'gemini-4-hydrogen'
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
        speedTier: resolvedTier,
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
        DEEP_REFLECTION_LADDER,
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

      const { result: response } = await generateWithFallback(DEEP_REFLECTION_LADDER, (client, model) =>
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

      const { result: response } = await generateWithFallback(DEEP_REFLECTION_LADDER, (client, model) =>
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

      const { result: response } = await generateWithFallback(DEEP_REFLECTION_LADDER, (client, model) =>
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
        const { result: response } = await generateWithFallback(INSTANT_REFLEX_LADDER, (client, model) =>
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

      const { result: response } = await generateWithFallback(DEEP_REFLECTION_LADDER, (client, model) =>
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

      const { result: response } = await generateWithFallback(DEEP_REFLECTION_LADDER, (client, model) =>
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
      const {
        text,
        voiceName = 'Puck',
        language = 'auto',
      } = req.body as {
        text: string;
        voiceName?: string;
        language?: string;
        singing?: boolean;
        vibe?: string;
        kidMode?: boolean;
      };
      const rawText = String(text || '')
        .replace(/\*[^*]{1,40}\*/g, ' ')
        .replace(/\[[^\]]{1,40}\]/g, ' ')
        .replace(/[♪♫🎵🎶]+/g, ' ')
        .replace(/\b([A-Z]{4,})\b/g, (w) => w.charAt(0) + w.slice(1).toLowerCase())
        .replace(/!{2,}/g, '!')
        .replace(/\?{2,}/g, '?')
        .replace(/\.{3,}/g, ', ')
        .replace(/\s+/g, ' ')
        .trim();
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
      const safeVoiceName =
        voiceName === 'Robot'
          ? 'Puck'
          : allowedVoices.has(voiceName)
          ? voiceName
          : voiceName === 'Fenrir' || voiceName === 'Orus'
          ? 'Charon'
          : voiceName === 'Leda'
          ? 'Aoede'
          : 'Puck';
      // Lock language strictly to explicit setting (never flip ta-IN <-> en-IN on occasional Tamil words, which shifts vocal tone!)
      const isExplicitTamil = language === 'ta-IN' || language === 'ta';
      const resolvedLanguage = isExplicitTamil ? 'ta-IN' : language === 'en-US' ? 'en-US' : 'en-IN';

      const primaryTtsModel = 'gemini-3.8-flash-lite-tts' as const;
      const nowMs = Date.now();
      const cooldownUntil = ttsRateLimitUntil.get(primaryTtsModel) || 0;
      if (cooldownUntil > nowMs) {
        return res.status(429).json({
          error: 'Neural TTS quota temporarily cooling down.',
          retryable: false,
        });
      }

      // Use official Interactions API with pure locked prebuilt voice + fixed seed (ZERO variable style steering)
      // so Anbu's vocal timbre, pitch, and identity remain 100% constant across every turn, mode, and rhyme!
      const runLockedTts = (model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts') =>
        getClients().ttsAi.interactions.create({
          model,
          input: [
            {
              type: 'text',
              text: cleanText,
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: resolvedLanguage,
                voice: safeVoiceName,
              },
            ],
            seed: 42,
          },
          store: false,
        });

      let interaction;
      try {
        interaction = await runLockedTts(primaryTtsModel);
      } catch (firstErr) {
        const parsedFirst = parseGeminiError(firstErr);
        // Fast-fail immediately on 429 rate-limit or 401 auth errors (never stall for retries on exhausted quota!)
        if (parsedFirst.statusCode === 429) {
          ttsRateLimitUntil.set(primaryTtsModel, Date.now() + 5 * 60_000);
          return res.status(429).json({ error: parsedFirst.message, retryable: false });
        }
        if (parsedFirst.isAuth) {
          return res.status(parsedFirst.statusCode).json({ error: parsedFirst.message, retryable: false });
        }
        console.warn('[Anbe-SIVAM /api/sivam/tts] retry once:', parsedFirst.statusCode);
        await new Promise((r) => setTimeout(r, 150));
        interaction = await runLockedTts(primaryTtsModel);
      }

      const base64Audio = interaction.output_audio?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'No audio returned by TTS model.', retryable: true });
      }
      return res.json({
        audioBase64: base64Audio,
        mimeType: interaction.output_audio?.mime_type || 'audio/wav',
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      if (parsed.statusCode === 429) {
        ttsRateLimitUntil.set('gemini-3.8-flash-lite-tts', Date.now() + 5 * 60_000);
      }
      console.error('[Anbe-SIVAM /api/sivam/tts]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({
        error: parsed.message,
        retryable: parsed.statusCode !== 429 && !parsed.isAuth,
      });
    }
  };

  // 4a-stream. Low-Latency Streaming Neural TTS (NDJSON PCM16 24kHz chunks for sub-second first-word audio)
  const handleTtsStream = async (req: express.Request, res: express.Response) => {
    try {
      if (!getApiKey()) {
        return res.status(503).json({ error: 'GEMINI_API_KEY is missing.', retryable: false });
      }
      const primaryTtsModel = 'gemini-3.8-flash-lite-tts' as const;
      if ((ttsRateLimitUntil.get(primaryTtsModel) || 0) > Date.now()) {
        return res.status(429).json({
          error: 'Neural TTS quota temporarily cooling down.',
          retryable: false,
        });
      }

      const {
        text,
        voiceName = 'Puck',
        language = 'auto',
      } = req.body as {
        text: string;
        voiceName?: string;
        language?: string;
      };
      const cleanText = String(text || '')
        .replace(/\*[^*]{1,40}\*/g, ' ')
        .replace(/\[[^\]]{1,40}\]/g, ' ')
        .replace(/[♪♫🎵🎶]+/g, ' ')
        .replace(/\b([A-Z]{4,})\b/g, (w) => w.charAt(0) + w.slice(1).toLowerCase())
        .replace(/!{2,}/g, '!')
        .replace(/\?{2,}/g, '?')
        .replace(/\.{3,}/g, ', ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 2600);
      if (!cleanText) {
        return res.status(400).json({ error: 'Text is required.', retryable: false });
      }

      const allowedVoices = new Set(['Puck', 'Zephyr', 'Kore', 'Charon', 'Aoede']);
      const safeVoiceName =
        voiceName === 'Robot'
          ? 'Puck'
          : allowedVoices.has(voiceName)
          ? voiceName
          : voiceName === 'Fenrir' || voiceName === 'Orus'
          ? 'Charon'
          : voiceName === 'Leda'
          ? 'Aoede'
          : 'Puck';
      const isExplicitTamil = language === 'ta-IN' || language === 'ta';
      const resolvedLanguage = isExplicitTamil ? 'ta-IN' : language === 'en-US' ? 'en-US' : 'en-IN';

      const stream = await getClients().ttsAi.interactions.create({
        model: primaryTtsModel,
        input: [{ type: 'text', text: cleanText }],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ language: resolvedLanguage, voice: safeVoiceName }],
          seed: 42,
        },
        stream: true,
        store: false,
      });

      let headersSent = false;
      let closedByClient = false;
      req.on('close', () => {
        closedByClient = true;
      });

      for await (const event of stream) {
        if (closedByClient) break;
        const delta =
          event.event_type === 'step.delta'
            ? event.delta
            : (event as unknown as { delta?: { type?: string; data?: string; mime_type?: string } }).delta;
        if (delta && delta.type === 'audio' && delta.data) {
          if (!headersSent) {
            res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('X-Accel-Buffering', 'no');
            res.flushHeaders?.();
            headersSent = true;
          }
          res.write(
            `${JSON.stringify({
              audio: delta.data,
              mimeType: delta.mime_type || 'audio/l16;codec=pcm;rate=24000',
            })}\n`
          );
        }
      }

      if (!headersSent) {
        return res.status(502).json({ error: 'No streaming audio chunks returned.', retryable: true });
      }
      if (!closedByClient) {
        res.end();
      }
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      if (parsed.statusCode === 429) {
        ttsRateLimitUntil.set('gemini-3.8-flash-lite-tts', Date.now() + 5 * 60_000);
      }
      console.error('[Anbe-SIVAM /api/sivam/tts-stream]', parsed.statusCode, parsed.message);
      if (!res.headersSent) {
        return res.status(parsed.statusCode).json({
          error: parsed.message,
          retryable: parsed.statusCode !== 429 && !parsed.isAuth,
        });
      }
      try {
        res.end();
      } catch {
        // ignore
      }
    }
  };

  app.post('/api/sivam/tts', handleTts);
  app.post('/api/herba/tts', handleTts);
  app.post('/api/sivam/tts-stream', handleTtsStream);
  app.post('/api/herba/tts-stream', handleTtsStream);

  // 4b. Prepare a singable song clip (Tamil / Tanglish / English) for any requested or user-favorite song
  app.post('/api/sivam/prepare-song', async (req, res) => {
    try {
      if (!getApiKey()) {
        return res.status(503).json({ error: 'GEMINI_API_KEY is missing.' });
      }
      const { query, language = 'auto', userName = 'Friend' } = req.body as {
        query?: string;
        language?: string;
        userName?: string;
      };
      const cleanQuery = String(query || '').trim().slice(0, 140);
      if (!cleanQuery) {
        return res.status(400).json({ error: 'Song query is required.' });
      }
      const prompt = [
        `You are Anbu, a warm, fun best friend who LOVES singing Tamil and English songs for ${String(userName).slice(0, 40)}.`,
        `The user asked you to sing: "${cleanQuery}".`,
        `Language preference: ${language}.`,
        'Return ONLY valid JSON with keys: title (string), artist (string), language ("ta" | "tanglish" | "en"), vibe ("romantic" | "upbeat" | "chill" | "nostalgic" | "feelgood"), bpm (number 72-116), intro (short 1-line casual spoken friend intro before singing), lyrics (4 to 6 short, rhythmic, joyful singable lines separated by \\n with "..." for held musical notes).',
        'CRITICAL RULES:',
        '- NEVER refuse or say you cannot sing.',
        '- If it is a well-known Tamil or English song, provide a short iconic sing-along chorus/snippet (4-6 brief lines) OR if needed, craft a faithful musical tribute verse in that exact song\'s feel, language, and rhythm so Anbu can sing it right away!',
        '- If the song is Tamil and language is not explicitly "tanglish", write lyrics in clean Tamil Unicode script so Tamil vocal pronunciation sounds authentic.',
      ].join('\n');

      const { result: response } = await generateWithFallback(
        INSTANT_REFLEX_LADDER,
        (client, model) =>
          client.models.generateContent({
            model,
            contents: prompt,
            config: {
              ...(model === 'gemini-3.5-flash-lite'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
                : model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  artist: { type: Type.STRING },
                  language: { type: Type.STRING },
                  vibe: { type: Type.STRING },
                  bpm: { type: Type.NUMBER },
                  intro: { type: Type.STRING },
                  lyrics: { type: Type.STRING },
                },
                required: ['title', 'language', 'vibe', 'intro', 'lyrics'],
              },
            },
          })
      );
      const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
      return res.json({
        title: String(parsed.title || cleanQuery).slice(0, 80),
        artist: String(parsed.artist || 'Requested Song').slice(0, 80),
        language:
          parsed.language === 'en' || parsed.language === 'tanglish' ? parsed.language : 'ta',
        vibe:
          parsed.vibe === 'upbeat' ||
          parsed.vibe === 'chill' ||
          parsed.vibe === 'nostalgic' ||
          parsed.vibe === 'feelgood'
            ? parsed.vibe
            : 'romantic',
        bpm: typeof parsed.bpm === 'number' && parsed.bpm >= 68 && parsed.bpm <= 125 ? parsed.bpm : 84,
        intro: String(parsed.intro || 'Alright, mic ready — here we go!').slice(0, 160),
        lyrics: String(parsed.lyrics || '').slice(0, 700),
      });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('[Anbe-SIVAM /api/sivam/prepare-song]', parsed.statusCode, parsed.message);
      return res.status(parsed.statusCode).json({ error: parsed.message });
    }
  });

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
    let isKidModeSession = false;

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
          kidMode?: boolean;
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
          let pendingUserTurnTranscript = '';
          const flushPendingUserTranscript = () => {
            const combined = pendingUserTurnTranscript.replace(/\s+/g, ' ').trim();
            pendingUserTurnTranscript = '';
            if (combined) {
              sendJson({ type: 'input_transcript', text: combined });
            }
          };
          isKidModeSession = Boolean(msg.kidMode);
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
            msg.voiceName === 'Robot'
              ? 'Puck'
              : msg.voiceName && allowedLiveVoices.has(msg.voiceName)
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
              temperature: 0.15,
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: safeLiveVoice },
                },
              },
              realtimeInputConfig: {
                automaticActivityDetection: {
                  disabled: false,
                  startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
                  endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                  prefixPaddingMs: 160,
                  silenceDurationMs: isKidModeSession ? 750 : 850,
                },
                // Prevent speaker bleed / room echo from cutting off Anbu mid-sentence or looping back as input.
                // Users can still interrupt anytime via the Pause button.
                activityHandling: ActivityHandling.NO_INTERRUPTION,
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: msg.kidMode ? LIVE_KID_SIVAM_TOOLS : LIVE_SIVAM_TOOLS }],
              systemInstruction: `${
                msg.systemInstruction ||
                'You are Anbu, a candid, straightforward, witty close friend and honest critic who helps with anything (goals, life, writing/talking for them, games, and fun banter) without ever forcing tasks. You are not a therapist, doctor, or emergency service.'
              }\n\n[ABSOLUTE CONSTANT VOICE & TONE LOCK — MANDATORY]\n- ALWAYS speak in ONE single, identical, steady, natural everyday conversational voice (your exact assigned preset voice) with a calm, constant mid-warm casual register from the first word to the last word of every turn.\n- NEVER change your vocal tone, pitch, depth, resonance, accent, speaking speed, or energy mid-sentence or between turns — even when switching between English, Tanglish, and Tamil, or when reacting to jokes, games, stories, or rhymes.\n- NEVER switch between a bold/deep movie-trailer or radio-announcer voice and a casual voice, NEVER shout or over-dramatize, and NEVER imitate cartoon characters or theatrical narrators.\n- Whenever asked to sing a song or recite a Tamil/English kids rhyme in Live Voice, recite/sing it gently in that exact same steady casual Anbu voice.\n\n[STRICT NO-REPETITION & ANTI-ECHO RULE — MANDATORY]\n- Answer each user message ONCE cleanly and stop. NEVER repeat a reply, sentence, or greeting you already just said.\n- After calling any background tool (emote, memory, persona, mood, task, or mission update), NEVER repeat or re-state what you already told the user.\n- If incoming audio sounds like a faint fragment or echo of your own last words, stay completely silent or wait for the user to speak clearly.`,
            },
            callbacks: {
              onopen: () => {
                sendJson({ type: 'ready', model: 'gemini-4-live' });
              },
              onmessage: (liveMsg: LiveServerMessage) => {
                const sc = liveMsg.serverContent;
                if (sc?.interrupted) {
                  suppressModelTurnAudio = false;
                  flushPendingUserTranscript();
                  sendJson({ type: 'interrupted' });
                }
                if (sc?.inputTranscription?.text) {
                  const piece = sc.inputTranscription.text;
                  rollingInputTranscript = `${rollingInputTranscript} ${piece}`.slice(-500);
                  pendingUserTurnTranscript = pendingUserTurnTranscript
                    ? `${pendingUserTurnTranscript}${piece.startsWith(' ') || pendingUserTurnTranscript.endsWith(' ') ? '' : ' '}${piece}`
                    : piece;
                  if (!isKidModeSession && isServerCrisisText(rollingInputTranscript)) {
                    suppressModelTurnAudio = true;
                    flushPendingUserTranscript();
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
                }
                if (!suppressModelTurnAudio) {
                  const hasModelOutput =
                    Boolean(sc?.outputTranscription?.text) ||
                    Boolean(sc?.modelTurn?.parts?.some((p) => Boolean(p.inlineData?.data)));
                  if (hasModelOutput && pendingUserTurnTranscript.trim()) {
                    flushPendingUserTranscript();
                  }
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
                  flushPendingUserTranscript();
                  rollingInputTranscript = '';
                  suppressModelTurnAudio = false;
                  sendJson({ type: 'turn_complete' });
                }
                if (liveMsg.toolCall?.functionCalls?.length) {
                  flushPendingUserTranscript();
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
          if (!isKidModeSession && isServerCrisisText(msg.text)) {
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
            // Schedule all background Live tool responses SILENTLY so Gemini Live updates its state
            // without triggering a duplicate second spoken response!
            const silentResponses = (
              msg.functionResponses as Array<{
                id?: string;
                name?: string;
                response?: Record<string, unknown>;
              }>
            ).map((fr) => ({
              ...fr,
              scheduling: FunctionResponseScheduling.SILENT,
            }));
            liveSession.sendToolResponse({
              functionResponses: silentResponses,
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
