import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  BookMarked,
  CalendarRange,
  Check,
  Download,
  Edit3,
  Lightbulb,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserCheck,
  X,
  Crown,
} from 'lucide-react';
import {
  FREE_TIER_LIMITS,
  type JournalEntry,
  type LifePillar,
  type MemoryCategory,
  type MoodEmotion,
  type SivamDatabase,
  type StoryMoodStamp,
  type UserPersonaFile,
  type UserPersonaSection,
} from '../types';
import { formatIstDate, toIstIsoDate } from '../utils/istTime';
import { createEmptyUserPersona, normalizeUserPersona } from '../services/localWorkspace';
import {
  requestJournalFollowUps,
  requestWeaveDailyStory,
  requestWeeklyHighlight,
  SivamApiError,
  type WeeklyHighlightResult,
} from '../services/sivamBrain';
import { evaluateCrisisSafety } from '../services/crisisController';
import {
  DEFAULT_CORE_PILLARS,
  extractStoryStandouts,
  getTodayIsoDate,
  inferMemoryCategory,
  inferPillarFromText,
  normalizePillarId,
} from '../services/anbuAgent';

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface JournalPageProps {
  db: SivamDatabase;
  onCreateEntry: (
    entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<JournalEntry>;
  onUpdateEntry: (entry: JournalEntry) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onAddReceipt: (input: { title: string; context: string; pillar: string }) => void;
  onDeleteReceipt: (id: string) => void;
  onSaveMemory: (
    text: string,
    category: MemoryCategory
  ) => Promise<{ ok: boolean; reason?: string }>;
  onUpdateMemory: (id: string, text: string, category: MemoryCategory) => Promise<void>;
  onTogglePinMemory: (id: string) => void;
  onDeleteMemory: (id: string) => Promise<void>;
  onUpdateUserPersona?: (next: UserPersonaFile) => Promise<UserPersonaFile>;
  onTriggerCrisis: (sourceText: string, reason?: string | null) => void;
  isPro?: boolean;
  onRequireUpgrade?: (reason?: string) => void;
}

type StoryTab = 'journal' | 'wins' | 'persona';
type TimelineFilter = 'all' | 'starred' | 'lessons' | 'chapters' | 'pinned';
type ComposerMode = 'happy_moment' | 'hard_lesson' | 'freeform';

const PERSONA_SECTIONS_META: Array<{
  key: UserPersonaSection;
  label: string;
  placeholder: string;
}> = [
  { key: 'likes', label: 'Likes & Favorites', placeholder: 'e.g. Filter coffee, late-night rides, Tamil melodies, cricket...' },
  { key: 'dislikes', label: 'Dislikes & Pet Peeves', placeholder: 'e.g. Fake politeness, crowded mornings, boring small talk...' },
  { key: 'dreams', label: 'Big Dreams & Bucket List', placeholder: 'e.g. Travel solo to Japan, start my own creative studio...' },
  { key: 'favoriteSongs', label: 'Favorite Songs (Shared with Anbu)', placeholder: 'e.g. Munbe Vaa, Nenjukkul Peidhidum, Count on Me...' },
  { key: 'goals', label: 'Goals & Better Self', placeholder: 'e.g. Build consistent gym habit, ship side project...' },
  { key: 'situation', label: 'Current Situation', placeholder: 'e.g. Living away from home, juggling exams and work...' },
  { key: 'lifestyle', label: 'Lifestyle & Habits', placeholder: 'e.g. Night owl, skips lunch when busy, loves evening walks...' },
  { key: 'career', label: 'Career & Work', placeholder: 'e.g. Frontend developer aiming for product lead role...' },
  { key: 'insecurities', label: 'Insecurities & Self-Doubt', placeholder: 'e.g. Overthinks speaking up in meetings, compares pace...' },
  { key: 'strengths', label: 'Strengths', placeholder: 'e.g. Shows up for friends, sharp problem solver...' },
  { key: 'growthEdges', label: 'Growth Edges', placeholder: 'e.g. Delays hard conversations, waits for perfect timing...' },
  { key: 'values', label: 'Values', placeholder: 'e.g. Honesty, family, independence, creative freedom...' },
];

const MOOD_STAMPS: Array<{ id: StoryMoodStamp; mappedEmotion: MoodEmotion }> = [
  { id: 'Energized', mappedEmotion: 'hopeful' },
  { id: 'Chill', mappedEmotion: 'calm' },
  { id: 'Grateful', mappedEmotion: 'grateful' },
  { id: 'Tired', mappedEmotion: 'tired' },
  { id: 'Overthinking', mappedEmotion: 'restless' },
  { id: 'Proud', mappedEmotion: 'content' },
];

const SPARK_PROMPTS: string[] = [
  'What made you smile today?',
  'One small win nobody noticed?',
  "What's on your mind right now?",
  'Who or what gave you good energy today?',
  'If today had a fun movie title, what would it be?',
  "What's something you handled better than you expected lately?",
];

const autoWeaveAttemptedDates = new Set<string>();

function formatShortDate(isoOrDate: string): string {
  return formatIstDate(isoOrDate, { month: 'short', day: 'numeric' }, 'en-US');
}

function formatTimelineDate(iso: string): string {
  return formatIstDate(
    iso,
    { weekday: 'long', month: 'short', day: 'numeric' },
    'en-US'
  );
}

function deriveStampFromMood(emotion?: MoodEmotion | null): StoryMoodStamp | null {
  if (!emotion) return null;
  if (emotion === 'hopeful') return 'Energized';
  if (emotion === 'calm') return 'Chill';
  if (emotion === 'grateful') return 'Grateful';
  if (emotion === 'tired') return 'Tired';
  if (emotion === 'restless' || emotion === 'anxious' || emotion === 'overwhelmed') {
    return 'Overthinking';
  }
  if (emotion === 'content') return 'Proud';
  return null;
}

export const JournalPage: React.FC<JournalPageProps> = ({
  db,
  onCreateEntry,
  onUpdateEntry,
  onDeleteEntry,
  onAddReceipt,
  onDeleteReceipt,
  onSaveMemory,
  onUpdateMemory,
  onDeleteMemory,
  onUpdateUserPersona,
  onTriggerCrisis,
  isPro = false,
  onRequireUpgrade,
}) => {
  const [activeTab, setActiveTab] = useState<StoryTab>('journal');

  const pillars: LifePillar[] = useMemo(
    () => (db.pillars && db.pillars.length > 0 ? db.pillars : DEFAULT_CORE_PILLARS),
    [db.pillars]
  );
  const activePillars = useMemo(() => pillars.filter((p) => !p.archived), [pillars]);
  const pillarNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of pillars) map[p.id] = p.name;
    return map;
  }, [pillars]);

  const wins = useMemo(() => db.resilienceReceipts || [], [db.resilienceReceipts]);

  const savedEntryCount = useMemo(
    () => db.journalEntries.filter((e) => e.entryType !== 'receipt').length,
    [db.journalEntries]
  );

  const storyChapters = useMemo(
    () => db.journalEntries.filter((e) => e.entryType === 'auto_story'),
    [db.journalEntries]
  );

  const starredDayEntries = useMemo(
    () =>
      db.journalEntries
        .filter((e) => e.starred || e.entryType === 'happy_moment')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.journalEntries]
  );

  const todayStarred = useMemo(() => {
    const todayIso = getTodayIsoDate(0);
    return starredDayEntries.some((e) => toIstIsoDate(e.createdAt) === todayIso);
  }, [starredDayEntries]);

  // --- Tab 1: Rich 3-Mode Composer (Free: Manual Quick Notes only; Pro: Star Happy Moment | Hard Learning | Quick Note) ---
  const [composerMode, setComposerMode] = useState<ComposerMode>(
    isPro ? 'happy_moment' : 'freeform'
  );
  useEffect(() => {
    if (!isPro && composerMode !== 'freeform') {
      setComposerMode('freeform');
    }
  }, [isPro, composerMode]);
  const [saveLessonToMemory, setSaveLessonToMemory] = useState(true);
  const [noteContent, setNoteContent] = useState('');
  const [selectedStamp, setSelectedStamp] = useState<StoryMoodStamp | null>(null);
  const [promptIndex, setPromptIndex] = useState<number | null>(null);
  const [noteReflection, setNoteReflection] = useState('');
  const [noteFollowUps, setNoteFollowUps] = useState<string[]>([]);
  const [askingReflect, setAskingReflect] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [noteNotice, setNoteNotice] = useState<string | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Voice-to-text dictation inside Quick Note composer
  const [dictating, setDictating] = useState(false);
  const [dictateLang, setDictateLang] = useState<'en-IN' | 'ta-IN'>(
    db.settings.conversationMode === 'en' ||
      db.settings.speechLanguage === 'en-IN' ||
      db.settings.speechLanguage === 'en-US'
      ? 'en-IN'
      : 'ta-IN'
  );
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // Auto-extraction toast when Anbu chimes in or weaves a chapter
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // --- Tab 1: Editorial Timeline, Search/Filter & Weekly Highlight ---
  const [weavingStory, setWeavingStory] = useState(false);
  const [loadingWeekly, setLoadingWeekly] = useState(false);
  const [weeklyRecap, setWeeklyRecap] = useState<WeeklyHighlightResult | null>(null);
  const [savingWeekly, setSavingWeekly] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [moodFilter, setMoodFilter] = useState<StoryMoodStamp | 'all'>('all');

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');

  // --- Tab 2: Win Wall & What SIVAM Remembers ---
  const [newWinText, setNewWinText] = useState('');
  const [newMemoryText, setNewMemoryText] = useState('');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editMemoryText, setEditMemoryText] = useState('');

  // --- Tab 3: Living user_persona file ---
  const persona = useMemo(() => normalizeUserPersona(db.userPersona), [db.userPersona]);
  const [personaSummaryDraft, setPersonaSummaryDraft] = useState(persona.summary);
  const [personaSectionDrafts, setPersonaSectionDrafts] = useState<Partial<Record<UserPersonaSection, string>>>({});
  const [confirmClearPersona, setConfirmClearPersona] = useState(false);
  const [personaSavedNotice, setPersonaSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setPersonaSummaryDraft(persona.summary);
  }, [persona.summary]);

  const totalPersonaNotes = useMemo(
    () =>
      PERSONA_SECTIONS_META.reduce((sum, sec) => sum + persona[sec.key].length, 0) +
      (persona.summary.trim() ? 1 : 0),
    [persona]
  );

  const flashPersonaNotice = (msg: string) => {
    setPersonaSavedNotice(msg);
    window.setTimeout(() => {
      setPersonaSavedNotice((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleSavePersonaSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateUserPersona) return;
    await onUpdateUserPersona({
      ...persona,
      summary: personaSummaryDraft.trim().slice(0, 320),
      updatedAt: new Date().toISOString(),
    });
    flashPersonaNotice('Updated user_persona snapshot.');
  };

  const handleAddPersonaInsight = async (section: UserPersonaSection, e: React.FormEvent) => {
    e.preventDefault();
    const raw = (personaSectionDrafts[section] || '').trim().slice(0, 180);
    if (raw.length < 2 || !onUpdateUserPersona) return;
    const existing = persona[section];
    if (existing.some((item) => item.toLowerCase() === raw.toLowerCase())) {
      setPersonaSectionDrafts((prev) => ({ ...prev, [section]: '' }));
      return;
    }
    await onUpdateUserPersona({
      ...persona,
      [section]: [raw, ...existing].slice(0, 12),
      updatedAt: new Date().toISOString(),
    });
    setPersonaSectionDrafts((prev) => ({ ...prev, [section]: '' }));
  };

  const handleRemovePersonaInsight = async (section: UserPersonaSection, index: number) => {
    if (!onUpdateUserPersona) return;
    await onUpdateUserPersona({
      ...persona,
      [section]: persona[section].filter((_, idx) => idx !== index),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleClearPersona = async () => {
    if (!onUpdateUserPersona) return;
    await onUpdateUserPersona(createEmptyUserPersona());
    setConfirmClearPersona(false);
    flashPersonaNotice('Cleared user_persona file.');
  };

  const handleDownloadPersonaFile = () => {
    const payload = {
      file: 'user_persona.json',
      userName: db.profile.name || 'Friend',
      updatedAt: persona.updatedAt || new Date().toISOString(),
      summary: persona.summary,
      situation: persona.situation,
      lifestyle: persona.lifestyle,
      career: persona.career,
      goals: persona.goals,
      insecurities: persona.insecurities,
      strengths: persona.strengths,
      growthEdges: persona.growthEdges,
      values: persona.values,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'user_persona.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    flashPersonaNotice('Downloaded user_persona.json');
  };

  const weaveStoryRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop error
      }
    };
  }, []);

  const flashSyncNotice = (msg: string) => {
    setSyncNotice(msg);
    window.setTimeout(() => {
      setSyncNotice((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  /**
   * Automatically extracts standout wins into Win Wall and durable life details
   * into What SIVAM Remembers when Anbu chimes in or weaves a daily story (Pro only).
   */
  const syncStandoutsToVault = async (sourceText: string) => {
    if (!isPro) return;
    const extracted = extractStoryStandouts({
      text: sourceText,
      pillars: activePillars,
      existingWinTitles: wins.map((w) => w.title),
      existingMemoryTexts: db.memories.map((m) => m.text),
    });

    const parts: string[] = [];
    if (extracted.win) {
      onAddReceipt(extracted.win);
      parts.push('1 win added to Win Wall');
    }
    if (extracted.memory && db.settings.memoryEnabled) {
      const saved = await onSaveMemory(extracted.memory.text, extracted.memory.category);
      if (saved.ok) {
        parts.push('1 detail saved to Memory');
      }
    }
    if (parts.length > 0) {
      flashSyncNotice(`Auto-synced: ${parts.join(' · ')}`);
    }
  };

  const toggleVoiceDictation = () => {
    if (dictating && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setDictating(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) {
      setNoteNotice('Voice dictation is not supported in this browser — you can type right here.');
      return;
    }

    try {
      const rec = new RecCtor();
      rec.lang = dictateLang;
      rec.interimResults = true;
      rec.continuous = false;
      const prefix = noteContent.trim() ? `${noteContent.trim()} ` : '';
      rec.onresult = (ev) => {
        let combined = '';
        for (let i = 0; i < ev.results.length; i++) {
          combined += ev.results[i]?.[0]?.transcript || '';
        }
        if (combined.trim()) {
          setNoteContent(`${prefix}${combined.trim()}`);
        }
      };
      rec.onerror = () => {
        setDictating(false);
      };
      rec.onend = () => {
        setDictating(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      setDictating(true);
      setNoteNotice(null);
      rec.start();
    } catch {
      setDictating(false);
    }
  };

  const handleSparkPrompt = () => {
    setPromptIndex((prev) => (prev === null ? 0 : (prev + 1) % SPARK_PROMPTS.length));
  };

  const handleWeaveTodayStory = async () => {
    if (!isPro) {
      onRequireUpgrade?.(
        '"Weave Today’s Story" is a Pro feature. Start your 7-day free trial to auto-weave daily chapters!'
      );
      return;
    }
    if (weavingStory) return;
    setWeavingStory(true);
    try {
      const completedTasks = (db.rhythmTasks || [])
        .filter((t) => t.completed)
        .slice(0, 6)
        .map((t) => t.title);
      const latestMood = db.moodCheckIns[0]
        ? `${db.moodCheckIns[0].emotion} (${db.moodCheckIns[0].intensity}/10)`
        : 'upbeat';
      const recentChatMsgs = db.messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-14)
        .map((m) => ({ role: m.role, text: m.text }));

      const woven = await requestWeaveDailyStory({
        userName: db.profile.name || 'Friend',
        messages: recentChatMsgs,
        completedTasks,
        moodSummary: latestMood,
        pillars: activePillars.map((p) => ({ id: p.id, name: p.name })),
        language: db.settings.conversationMode || db.settings.speechLanguage || 'ta',
      });

      const stamp = deriveStampFromMood(woven.dominantMood);
      await onCreateEntry({
        title: woven.title,
        content: woven.story,
        moodEmotion: woven.dominantMood,
        moodStamp: stamp,
        moodIntensity: db.moodCheckIns[0]?.intensity ?? null,
        followUpQuestions: [],
        entryType: 'auto_story',
        linkedPillars: woven.linkedPillars,
      });

      // Automatically extract standout wins & key life details from woven story + recent user turns
      const userTurnsText = recentChatMsgs
        .filter((m) => m.role === 'user')
        .map((m) => m.text)
        .join('. ');
      await syncStandoutsToVault(`${woven.story} ${userTurnsText}`);
    } catch (err) {
      if (err instanceof SivamApiError && err.code === 'UPGRADE_REQUIRED') {
        onRequireUpgrade?.(err.message);
      }
    } finally {
      setWeavingStory(false);
    }
  };
  weaveStoryRef.current = handleWeaveTodayStory;

  useEffect(() => {
    if (!isPro) return;
    const todayIso = getTodayIsoDate(0);
    if (autoWeaveAttemptedDates.has(todayIso)) return;
    const hasStoryToday = storyChapters.some((e) => toIstIsoDate(e.createdAt) === todayIso);
    if (hasStoryToday) {
      autoWeaveAttemptedDates.add(todayIso);
      return;
    }
    const userTurnsToday = db.messages.filter(
      (m) => m.role === 'user' && toIstIsoDate(m.timestamp) === todayIso
    ).length;
    if (userTurnsToday >= 2) {
      autoWeaveAttemptedDates.add(todayIso);
      void weaveStoryRef.current();
    }
  }, [isPro, db.messages, storyChapters]);

  const handleGenerateWeeklyHighlight = async () => {
    if (!isPro) {
      onRequireUpgrade?.(
        '"Weekly Highlight" is a Pro feature. Start your 7-day free trial for weekly AI recaps!'
      );
      return;
    }
    if (loadingWeekly) return;
    setLoadingWeekly(true);
    try {
      const cutoff = Date.now() - 7 * 86_400_000;
      const recentEntries = db.journalEntries
        .filter((e) => new Date(e.createdAt).getTime() >= cutoff && e.entryType !== 'receipt')
        .slice(0, 10);
      const recentWins = wins
        .filter((w) => {
          const t = new Date(`${toIstIsoDate(w.date)}T12:00:00+05:30`).getTime();
          return Number.isNaN(t) || t >= cutoff;
        })
        .map((w) => w.title);
      const completedTasks = (db.rhythmTasks || [])
        .filter((t) => t.completed)
        .map((t) => t.title);
      const moodLabels = [
        ...recentEntries.map((e) => e.moodStamp || deriveStampFromMood(e.moodEmotion) || ''),
        ...db.moodCheckIns
          .filter((m) => new Date(m.createdAt).getTime() >= cutoff)
          .map((m) => deriveStampFromMood(m.emotion) || m.emotion),
      ].filter(Boolean);

      const recap = await requestWeeklyHighlight({
        userName: db.profile.name || 'Friend',
        recentWins,
        completedTasks,
        recentEntries: recentEntries.map((e) => ({
          title: e.title,
          content: e.content,
          moodStamp: e.moodStamp,
        })),
        moodLabels,
        pillars: activePillars.map((p) => ({ id: p.id, name: p.name })),
        language: db.settings.conversationMode || db.settings.speechLanguage || 'ta',
      });
      setWeeklyRecap(recap);
    } catch (err) {
      if (err instanceof SivamApiError && err.code === 'UPGRADE_REQUIRED') {
        onRequireUpgrade?.(err.message);
      }
    } finally {
      setLoadingWeekly(false);
    }
  };

  const handleSaveWeeklyRecap = async () => {
    if (!weeklyRecap || savingWeekly) return;
    setSavingWeekly(true);
    try {
      const winsList =
        weeklyRecap.topWins.length > 0
          ? `\n\nTop wins: ${weeklyRecap.topWins.join(' · ')}`
          : '';
      await onCreateEntry({
        title: weeklyRecap.title,
        content: `${weeklyRecap.summary}${winsList}\n\nTakeaway: ${weeklyRecap.takeaway}`,
        moodStamp: (MOOD_STAMPS.find((m) => m.id === weeklyRecap.dominantMood)?.id ||
          'Proud') as StoryMoodStamp,
        moodEmotion: 'hopeful',
        moodIntensity: null,
        pinned: true,
        followUpQuestions: [],
        entryType: 'weekly_highlight',
        linkedPillars: weeklyRecap.linkedPillars,
      });
      setWeeklyRecap(null);
    } finally {
      setSavingWeekly(false);
    }
  };

  const handleSaveEntryEdit = async (entry: JournalEntry) => {
    await onUpdateEntry({
      ...entry,
      title: editTitle.trim() || entry.title,
      content: editBody.trim() || entry.content,
      updatedAt: new Date().toISOString(),
    });
    setEditingEntryId(null);
  };

  const handleTogglePinEntry = async (entry: JournalEntry) => {
    await onUpdateEntry({
      ...entry,
      pinned: !entry.pinned,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleStarEntry = async (entry: JournalEntry) => {
    await onUpdateEntry({
      ...entry,
      starred: !entry.starred,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAskAnbuChimeIn = async () => {
    const trimmed = noteContent.trim();
    if (trimmed.length < 8) {
      setNoteNotice('Write a line or two first if you want Anbu to chime in.');
      return;
    }
    setNoteNotice(null);
    const safety = evaluateCrisisSafety(trimmed);
    if (safety.triggered) {
      onTriggerCrisis(trimmed, safety.matchedReason);
      return;
    }
    setAskingReflect(true);
    try {
      const stampObj = MOOD_STAMPS.find((m) => m.id === selectedStamp);
      const res = await requestJournalFollowUps({
        entryText: trimmed,
        moodEmotion: stampObj?.mappedEmotion || db.moodCheckIns[0]?.emotion || null,
        language: db.settings.conversationMode || db.settings.speechLanguage || 'ta',
      });
      if (res.crisisTriggered) {
        onTriggerCrisis(trimmed, 'Possible distress detected');
        return;
      }
      setNoteReflection(res.reflection);
      setNoteFollowUps(res.questions.slice(0, 2));

      // Automatically extract standout wins & key life details into Win Wall & Memory
      await syncStandoutsToVault(trimmed);
    } catch {
      setNoteNotice('Could not reach Anbu right now—you can still save privately.');
    } finally {
      setAskingReflect(false);
    }
  };

  const handleSaveQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteContent.trim();
    if (trimmed.length < 2) return;
    if (!isPro && savedEntryCount >= FREE_TIER_LIMITS.maxManualJournalEntries) {
      onRequireUpgrade?.(
        `Free plan supports up to ${FREE_TIER_LIMITS.maxManualJournalEntries} saved Quick Notes. Start your 7-day Pro trial for unlimited Story & Journal entries!`
      );
      return;
    }
    if (dictating && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setDictating(false);
    }
    setNoteNotice(null);
    const safety = evaluateCrisisSafety(trimmed);
    if (safety.triggered) {
      onTriggerCrisis(trimmed, safety.matchedReason);
      return;
    }
    setSavingNote(true);
    try {
      const stampObj = MOOD_STAMPS.find((m) => m.id === selectedStamp);
      const inferredPillar = inferPillarFromText(trimmed, activePillars);
      const defaultTitle =
        composerMode === 'happy_moment'
          ? 'Starred Happy Moment'
          : composerMode === 'hard_lesson'
          ? 'Hard Learning'
          : promptIndex !== null
          ? SPARK_PROMPTS[promptIndex]
          : 'Quick Note';
      const effectiveStamp: StoryMoodStamp | null =
        selectedStamp || (composerMode === 'happy_moment' ? 'Grateful' : null);

      await onCreateEntry({
        title: defaultTitle,
        content: trimmed,
        moodEmotion:
          stampObj?.mappedEmotion || (composerMode === 'happy_moment' ? 'grateful' : null),
        moodStamp: effectiveStamp,
        moodIntensity: null,
        starred: composerMode === 'happy_moment',
        linkedPillars: [inferredPillar],
        followUpQuestions: noteFollowUps,
        aiReflection: noteReflection || undefined,
        entryType: composerMode,
      });

      let extraSavedMsg = '';
      if (composerMode === 'hard_lesson' && saveLessonToMemory) {
        const lessonLine = `Lesson learned: ${trimmed.slice(0, 200)}`;
        if (db.settings.memoryEnabled) {
          await onSaveMemory(lessonLine, 'context');
        }
        if (onUpdateUserPersona) {
          const nextGrowth = [trimmed.slice(0, 175), ...persona.growthEdges.filter((g) => g.toLowerCase() !== trimmed.toLowerCase())].slice(0, 12);
          await onUpdateUserPersona({
            ...persona,
            growthEdges: nextGrowth,
            updatedAt: new Date().toISOString(),
          });
        }
        extraSavedMsg = ' & saved to Anbu’s Memory';
      }

      setNoteContent('');
      setSelectedStamp(null);
      setPromptIndex(null);
      setNoteReflection('');
      setNoteFollowUps([]);
      setNoteNotice(
        composerMode === 'happy_moment'
          ? 'Starred today’s happy moment in your Story!'
          : composerMode === 'hard_lesson'
          ? `Hard learning logged${extraSavedMsg}.`
          : 'Saved privately to your timeline.'
      );
      window.setTimeout(() => setNoteNotice(null), 2800);
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddWinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newWinText.trim();
    if (title.length < 2) return;
    const autoPillar = inferPillarFromText(title, activePillars);
    onAddReceipt({
      title,
      context: `Saved to Win Wall on ${getTodayIsoDate(0)}.`,
      pillar: autoPillar,
    });
    setNewWinText('');
  };

  const handleAddMemorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newMemoryText.trim();
    if (text.length < 2) return;
    const autoCategory = inferMemoryCategory(text);
    const res = await onSaveMemory(text, autoCategory);
    if (res.ok) {
      setNewMemoryText('');
    }
  };

  const handleSaveMemoryEdit = async (id: string) => {
    const cleaned = editMemoryText.trim();
    if (cleaned.length < 2) return;
    await onUpdateMemory(id, cleaned, inferMemoryCategory(cleaned));
    setEditingMemoryId(null);
  };

  // Filtered & sorted timeline entries (pinned filter, chapters filter, mood filter, search)
  const timelineEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...db.journalEntries]
      .filter((entry) => {
        if (entry.entryType === 'receipt') return false;
        if (
          timelineFilter === 'starred' &&
          !entry.starred &&
          entry.entryType !== 'happy_moment'
        ) {
          return false;
        }
        if (timelineFilter === 'lessons' && entry.entryType !== 'hard_lesson') {
          return false;
        }
        if (
          timelineFilter === 'chapters' &&
          entry.entryType !== 'auto_story' &&
          entry.entryType !== 'weekly_highlight'
        ) {
          return false;
        }
        if (timelineFilter === 'pinned' && !entry.pinned) {
          return false;
        }
        const entryStamp = entry.moodStamp || deriveStampFromMood(entry.moodEmotion);
        if (moodFilter !== 'all' && entryStamp !== moodFilter) {
          return false;
        }
        if (q) {
          const pillarNames = (entry.linkedPillars || [])
            .map((pid) => pillarNameById[normalizePillarId(pid)] || pid)
            .join(' ');
          const haystack = `${entry.title} ${entry.content} ${entry.aiReflection || ''} ${
            entryStamp || ''
          } ${pillarNames}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [db.journalEntries, timelineFilter, moodFilter, searchQuery, pillarNameById]);

  const totalTimelineCount = useMemo(
    () => db.journalEntries.filter((e) => e.entryType !== 'receipt').length,
    [db.journalEntries]
  );

  const activePrompt = promptIndex !== null ? SPARK_PROMPTS[promptIndex] : null;

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      {/* ── HEADER & TWO CLEAN SUB-TABS ── */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-sanctuary-deep tracking-tight">
          Story
        </h1>

        <div
          role="tablist"
          aria-label="Story sections"
          className="inline-flex rounded-2xl bg-[#EAE5DA] p-1 border border-[#D8D1C4] self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'journal'}
            onClick={() => setActiveTab('journal')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'journal'
                ? 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                : 'text-[#4D6872] hover:text-sanctuary-deep'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Journal &amp; Chapters</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'wins'}
            onClick={() => setActiveTab('wins')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'wins'
                ? 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                : 'text-[#4D6872] hover:text-sanctuary-deep'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Win Wall &amp; Memory</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'persona'}
            onClick={() => setActiveTab('persona')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'persona'
                ? 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                : 'text-[#4D6872] hover:text-sanctuary-deep'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>User Persona</span>
          </button>
        </div>
      </header>

      {/* Auto-Sync Banner (when wins or details are extracted into Win Wall / Memory) */}
      {syncNotice && (
        <div
          role="status"
          className="rounded-2xl bg-sanctuary-tint border border-sanctuary-mist px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold text-sanctuary-deep"
        >
          <span className="inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-sanctuary-pine shrink-0" />
            <span>{syncNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('wins')}
            className="text-sanctuary-pine hover:underline cursor-pointer shrink-0"
          >
            View Vault
          </button>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
          TAB 1: JOURNAL & CHAPTERS
      ═══════════════════════════════════════════════════════ */}
      {activeTab === 'journal' && (
        <div className="space-y-7">
          {/* 0. Starred Days Ribbon (Quick 1-Tap Star Today + Recent Starred Days) */}
          <section className="rounded-3xl bg-[#FBF7EE] border border-[#E5D7B8] px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-2xl bg-amber-100 border border-amber-300/70 flex items-center justify-center shrink-0">
                <Star className="w-4 h-4 text-amber-600 fill-amber-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-sanctuary-deep">
                  Starred Days · <span className="tabular-nums">{starredDayEntries.length}</span>{' '}
                  {starredDayEntries.length === 1 ? 'happy moment' : 'happy moments'}
                </p>
                {starredDayEntries.length > 0 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mt-1">
                    {starredDayEntries.slice(0, 6).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTimelineFilter('starred')}
                        className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white border border-[#E5D7B8] px-2.5 py-0.5 text-[11px] font-semibold text-sanctuary-deep hover:border-amber-500 transition cursor-pointer"
                      >
                        <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                        <span>{formatShortDate(item.createdAt)}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-sanctuary-muted">
                    Star a happy moment from your day — or tell Anbu “Star today because...” by voice.
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!isPro) {
                  onRequireUpgrade?.(
                    'Star Happy Moments is a Pro Story feature. Start your 7-day free trial or use Quick Note below!'
                  );
                  return;
                }
                setComposerMode('happy_moment');
                composerTextareaRef.current?.focus();
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-2xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              {isPro ? (
                <Star className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>{todayStarred ? 'Add Another Happy Moment' : 'Star Today'}</span>
            </button>
          </section>

          {/* 1. Rich 3-Mode Composer (Free: Manual Quick Notes up to 10; Pro: Star Happy Moment | Hard Learning | Quick Note) */}
          <form
            onSubmit={handleSaveQuickNote}
            className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-3.5"
          >
            {/* Mode Switcher + Spark a Prompt + Private indicator */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="Journal entry type"
                  className="inline-flex items-center rounded-2xl bg-[#F4F2EC] p-1 border border-[#E2DDD2]"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={composerMode === 'happy_moment'}
                    onClick={() => {
                      if (!isPro) {
                        onRequireUpgrade?.(
                          'Star Happy Moments is a Pro Story feature. Free plan includes Manual Quick Notes (up to 10 entries).'
                        );
                        return;
                      }
                      setComposerMode('happy_moment');
                    }}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      composerMode === 'happy_moment'
                        ? 'bg-amber-600 text-white'
                        : 'text-sanctuary-muted hover:text-sanctuary-deep'
                    }`}
                  >
                    {isPro ? (
                      <Star className={`w-3.5 h-3.5 ${composerMode === 'happy_moment' ? 'fill-current' : ''}`} />
                    ) : (
                      <Lock className="w-3 h-3 text-amber-600" />
                    )}
                    <span>Star Happy Moment</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={composerMode === 'hard_lesson'}
                    onClick={() => {
                      if (!isPro) {
                        onRequireUpgrade?.(
                          'Hard Learning logs with Memory sync are a Pro Story feature. Free plan includes Manual Quick Notes (up to 10 entries).'
                        );
                        return;
                      }
                      setComposerMode('hard_lesson');
                    }}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      composerMode === 'hard_lesson'
                        ? 'bg-sanctuary-deep text-sanctuary-light'
                        : 'text-sanctuary-muted hover:text-sanctuary-deep'
                    }`}
                  >
                    {isPro ? (
                      <BookMarked className="w-3.5 h-3.5" />
                    ) : (
                      <Lock className="w-3 h-3 text-amber-600" />
                    )}
                    <span>Hard Learning</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={composerMode === 'freeform'}
                    onClick={() => setComposerMode('freeform')}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      composerMode === 'freeform'
                        ? 'bg-sanctuary-deep text-sanctuary-light'
                        : 'text-sanctuary-muted hover:text-sanctuary-deep'
                    }`}
                  >
                    Quick Note
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSparkPrompt}
                  className="inline-flex items-center gap-1.5 rounded-full bg-sanctuary-paper hover:bg-sanctuary-tint border border-sanctuary-border px-3 py-1 text-xs font-semibold text-sanctuary-pine hover:text-sanctuary-deep transition cursor-pointer whitespace-nowrap"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-sanctuary-amber" />
                  <span>Spark a Prompt</span>
                </button>
              </div>

              <span className="inline-flex items-center gap-1.5 text-xs text-sanctuary-subtle">
                <Lock className="w-3.5 h-3.5 text-sanctuary-pine" />
                <span>Private by default</span>
                {!isPro && (
                  <span className="ml-1 rounded-md bg-sanctuary-paper border border-sanctuary-border px-2 py-0.5 text-[11px] font-semibold text-sanctuary-deep tabular-nums">
                    {savedEntryCount}/{FREE_TIER_LIMITS.maxManualJournalEntries} saved
                  </span>
                )}
              </span>
            </div>

            {/* Active Sparked Prompt Kicker */}
            {activePrompt && (
              <div className="rounded-2xl bg-sanctuary-paper border border-[#E5DDD0] px-3.5 py-2 flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-medium text-sanctuary-deep">
                  {activePrompt}
                </p>
                <button
                  type="button"
                  onClick={() => setPromptIndex(null)}
                  aria-label="Clear prompt"
                  className="p-1 text-sanctuary-subtle hover:text-sanctuary-deep cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Textarea with Compact Voice Dictation Controls Inside */}
            <div className="relative">
              <textarea
                ref={composerTextareaRef}
                rows={3}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                maxLength={4000}
                placeholder={
                  dictating
                    ? `Listening (${dictateLang === 'ta-IN' ? 'Tamil' : 'English / Tanglish'})... speak freely`
                    : activePrompt ||
                      (composerMode === 'happy_moment'
                        ? 'What made today worth starring? A laugh, a small joy, a proud win...'
                        : composerMode === 'hard_lesson'
                        ? 'Write a hard lesson or tough realization so future-you remembers it...'
                        : 'Write anything on your mind — stays private unless you ask Anbu to chime in...')
                }
                className="w-full rounded-2xl border border-sanctuary-border bg-sanctuary-paper/70 px-4 py-3 pr-24 text-sm sm:text-[15px] text-sanctuary-deep placeholder:text-[#7D979E] leading-relaxed focus:outline-none focus:border-sanctuary-pine focus:bg-white transition resize-y"
              />

              {/* Compact Mic + Language Toggle inside composer */}
              <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDictateLang((l) => (l === 'en-IN' ? 'ta-IN' : 'en-IN'))}
                  title="Switch dictation language between English/Tanglish and Tamil"
                  className="rounded-lg bg-white/90 hover:bg-sanctuary-tint border border-sanctuary-border px-2 py-1 text-[11px] font-semibold text-sanctuary-pine transition cursor-pointer"
                >
                  {dictateLang === 'ta-IN' ? 'Tamil' : 'EN'}
                </button>
                <button
                  type="button"
                  onClick={toggleVoiceDictation}
                  aria-label={dictating ? 'Stop voice journaling' : 'Start voice journaling'}
                  title={
                    dictating
                      ? 'Stop voice journaling'
                      : `Voice journal (${dictateLang === 'ta-IN' ? 'Tamil' : 'English / Tanglish'})`
                  }
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition cursor-pointer ${
                    dictating
                      ? 'bg-sanctuary-amber text-white border-sanctuary-amber'
                      : 'bg-white/90 hover:bg-sanctuary-tint text-sanctuary-deep border-sanctuary-border'
                  }`}
                >
                  {dictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Hard Learning -> Save to Anbu's Memory Toggle */}
            {composerMode === 'hard_lesson' && (
              <label className="flex items-center gap-2 rounded-2xl bg-sanctuary-tint/70 border border-sanctuary-mist px-3.5 py-2 text-xs font-semibold text-sanctuary-deep cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveLessonToMemory}
                  onChange={(e) => setSaveLessonToMemory(e.target.checked)}
                  className="rounded border-sanctuary-pine text-sanctuary-pine focus:ring-sanctuary-pine"
                />
                <span>Also save this hard learning to Anbu’s Memory &amp; Growth Edges</span>
              </label>
            )}

            {/* Compact Row of Optional 1-Tap Mood Stamps */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#7D979E] mr-1">Mood:</span>
              {MOOD_STAMPS.map((stamp) => {
                const active = selectedStamp === stamp.id;
                return (
                  <button
                    key={stamp.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedStamp(active ? null : stamp.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium border transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-sanctuary-deep text-sanctuary-light border-sanctuary-deep'
                        : 'bg-sanctuary-paper/75 text-[#4D6872] border-[#E2DDD2] hover:border-sanctuary-pine hover:text-sanctuary-deep'
                    }`}
                  >
                    {stamp.id}
                  </button>
                );
              })}
            </div>

            {noteNotice && <p className="text-xs font-medium text-sanctuary-pine">{noteNotice}</p>}

            {noteReflection && (
              <div className="rounded-2xl bg-sanctuary-tint border border-sanctuary-border px-4 py-3 space-y-1">
                <p className="text-sm text-sanctuary-deep leading-relaxed">{noteReflection}</p>
                {noteFollowUps.length > 0 && (
                  <p className="text-xs text-sanctuary-pine italic">{noteFollowUps[0]}</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                disabled={askingReflect || noteContent.trim().length < 8}
                onClick={handleAskAnbuChimeIn}
                className="inline-flex items-center gap-1.5 min-h-[40px] rounded-2xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint px-4 py-2 text-xs font-semibold text-sanctuary-deep transition cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                {askingReflect ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sanctuary-pine" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-sanctuary-pine" />
                )}
                <span>{askingReflect ? 'Thinking...' : 'Ask Anbu to chime in'}</span>
              </button>

              <button
                type="submit"
                disabled={savingNote || noteContent.trim().length < 2}
                className={`inline-flex items-center gap-1.5 min-h-[40px] rounded-2xl px-4 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                  composerMode === 'happy_moment'
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light'
                }`}
              >
                {composerMode === 'happy_moment' ? (
                  <Star className="w-3.5 h-3.5 fill-current" />
                ) : composerMode === 'hard_lesson' ? (
                  <BookMarked className="w-3.5 h-3.5" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>
                  {savingNote
                    ? 'Saving...'
                    : composerMode === 'happy_moment'
                    ? 'Star Today’s Moment'
                    : composerMode === 'hard_lesson'
                    ? 'Save Hard Learning'
                    : 'Save Privately'}
                </span>
              </button>
            </div>
          </form>

          {/* 2. Editorial Timeline Header + Weekly Highlight + Weave Today's Story */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-2xl font-semibold text-sanctuary-deep">
                Chapters &amp; Notes
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateWeeklyHighlight}
                  disabled={loadingWeekly}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-2xl bg-white hover:bg-sanctuary-paper border border-sanctuary-border disabled:opacity-55 text-sanctuary-deep px-3.5 py-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  {loadingWeekly ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sanctuary-amber" />
                  ) : !isPro ? (
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                  ) : (
                    <CalendarRange className="w-3.5 h-3.5 text-sanctuary-amber" />
                  )}
                  <span>{loadingWeekly ? 'Building recap...' : 'Weekly Highlight'}</span>
                  {!isPro && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                      <Crown className="w-2.5 h-2.5 text-amber-600" />
                      Pro
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleWeaveTodayStory}
                  disabled={weavingStory}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-2xl bg-sanctuary-pine hover:bg-sanctuary-accent-hover disabled:opacity-55 text-white px-4 py-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  {weavingStory ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : !isPro ? (
                    <Lock className="w-3.5 h-3.5 text-amber-200" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-sanctuary-dew" />
                  )}
                  <span>{weavingStory ? 'Weaving today’s story...' : 'Weave Today’s Story'}</span>
                  {!isPro && (
                    <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                      Pro
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Generated Weekly Highlight Card */}
            {weeklyRecap && (
              <article className="rounded-3xl bg-sanctuary-deep text-sanctuary-light p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-sanctuary-mist">
                      Weekly Highlight · Dominant vibe: {weeklyRecap.dominantMood}
                    </p>
                    <h3 className="font-serif text-xl sm:text-2xl font-semibold mt-1">
                      {weeklyRecap.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWeeklyRecap(null)}
                    aria-label="Close weekly highlight"
                    className="p-1.5 text-sanctuary-mist hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-sm text-[#E9F1F0] leading-relaxed">{weeklyRecap.summary}</p>

                {weeklyRecap.topWins.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-xs font-semibold text-sanctuary-dew">Top Wins This Week</p>
                    <ul className="space-y-1">
                      {weeklyRecap.topWins.map((w, idx) => (
                        <li
                          key={idx}
                          className="text-xs sm:text-sm text-sanctuary-light flex items-start gap-2"
                        >
                          <Trophy className="w-3.5 h-3.5 text-sanctuary-dew shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-3 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-[#C5DCDE] italic">{weeklyRecap.takeaway}</p>
                  <button
                    type="button"
                    onClick={handleSaveWeeklyRecap}
                    disabled={savingWeekly}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-paper hover:bg-white text-sanctuary-deep px-3.5 py-2 text-xs font-semibold transition cursor-pointer shrink-0 self-start sm:self-auto whitespace-nowrap"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{savingWeekly ? 'Saving...' : 'Save to Timeline'}</span>
                  </button>
                </div>
              </article>
            )}

            {/* Lightweight Search & Filter Bar */}
            {totalTimelineCount > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-[#7D979E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search notes, chapters, or pillars..."
                    aria-label="Search journal entries"
                    className="w-full rounded-2xl border border-sanctuary-border bg-white pl-9 pr-8 py-2 text-xs sm:text-sm text-sanctuary-deep placeholder:text-sanctuary-subtle focus:outline-none focus:border-sanctuary-pine"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-sanctuary-subtle hover:text-sanctuary-deep cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'starred', label: 'Starred Moments' },
                      { id: 'lessons', label: 'Hard Learnings' },
                      { id: 'chapters', label: 'Chapters' },
                      { id: 'pinned', label: 'Pinned' },
                    ] as Array<{ id: TimelineFilter; label: string }>
                  ).map((tab) => {
                    const active = timelineFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTimelineFilter(tab.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap border ${
                          active
                            ? 'bg-sanctuary-deep text-sanctuary-light border-sanctuary-deep'
                            : 'bg-white text-sanctuary-muted border-sanctuary-border hover:text-sanctuary-deep'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}

                  <select
                    aria-label="Filter by mood"
                    value={moodFilter}
                    onChange={(e) => setMoodFilter(e.target.value as StoryMoodStamp | 'all')}
                    className="rounded-xl border border-sanctuary-border bg-white px-2.5 py-1.5 text-xs font-semibold text-sanctuary-deep cursor-pointer"
                  >
                    <option value="all">Mood: All</option>
                    {MOOD_STAMPS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Editorial Timeline */}
            {timelineEntries.length === 0 ? (
              <p className="text-sm text-sanctuary-subtle py-3">
                {totalTimelineCount > 0
                  ? 'No entries match your current filter — clear the search or switch back to All.'
                  : 'Tap “Weave Today’s Story” to turn today’s chats and quests into a 3-sentence chapter, or save a quick note above.'}
              </p>
            ) : (
              <div className="relative pl-5 sm:pl-6 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-sanctuary-border">
                {timelineEntries.map((entry) => {
                  const isChapter =
                    entry.entryType === 'auto_story' || entry.entryType === 'weekly_highlight';
                  const isWeekly = entry.entryType === 'weekly_highlight';
                  const isHappyMoment = entry.entryType === 'happy_moment' || Boolean(entry.starred);
                  const isHardLesson = entry.entryType === 'hard_lesson';
                  const isEditing = editingEntryId === entry.id;
                  const entryStamp = entry.moodStamp || deriveStampFromMood(entry.moodEmotion);
                  const pillarLabels = (entry.linkedPillars || []).map(
                    (pid) => pillarNameById[normalizePillarId(pid)] || pid
                  );

                  return (
                    <article
                      key={entry.id}
                      className={`relative rounded-3xl border p-5 sm:p-6 space-y-2.5 ${
                        isWeekly
                          ? 'bg-sanctuary-tint border-sanctuary-mist'
                          : isHappyMoment
                          ? 'bg-[#FFFDF6] border-[#E5D3A8]'
                          : isHardLesson
                          ? 'bg-[#F4F8F8] border-[#BCD4D7]'
                          : isChapter
                          ? 'bg-white border-sanctuary-border'
                          : 'bg-sanctuary-paper/90 border-[#DFD8CA]'
                      }`}
                    >
                      {/* Timeline node dot */}
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[21px] sm:-left-[25px] top-6 w-2.5 h-2.5 rounded-full ring-4 ring-[#F4F2EC] ${
                          isHappyMoment
                            ? 'bg-amber-500'
                            : isHardLesson
                            ? 'bg-sanctuary-deep'
                            : isWeekly
                            ? 'bg-sanctuary-deep'
                            : isChapter
                            ? 'bg-sanctuary-pine'
                            : 'bg-sanctuary-amber'
                        }`}
                      />

                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-sanctuary-muted">
                            <span>{formatTimelineDate(entry.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                isHappyMoment
                                  ? 'text-amber-700'
                                  : isHardLesson
                                  ? 'text-sanctuary-deep'
                                  : isChapter
                                  ? 'text-sanctuary-pine'
                                  : 'text-[#A66A56]'
                              }
                            >
                              {isWeekly
                                ? 'Weekly Highlight'
                                : isHappyMoment
                                ? 'Starred Happy Moment'
                                : isHardLesson
                                ? 'Hard Learning'
                                : isChapter
                                ? 'Daily Chapter'
                                : 'Private Note'}
                            </span>
                            {entryStamp && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-sanctuary-deep">{entryStamp}</span>
                              </>
                            )}
                            {pillarLabels.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{pillarLabels.join(' · ')}</span>
                              </>
                            )}
                          </div>

                          {!isEditing &&
                            (isChapter || (entry.title && entry.title !== 'Quick Note')) && (
                              <h3 className="font-serif text-xl font-semibold text-sanctuary-deep mt-1">
                                {entry.title}
                              </h3>
                            )}
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleStarEntry(entry)}
                            aria-label={entry.starred ? 'Remove day star' : 'Star this day'}
                            title={entry.starred ? 'Starred day' : 'Star this day'}
                            className={`p-1.5 transition cursor-pointer ${
                              entry.starred || entry.entryType === 'happy_moment'
                                ? 'text-amber-500'
                                : 'text-[#9DB0B5] hover:text-amber-600'
                            }`}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                entry.starred || entry.entryType === 'happy_moment'
                                  ? 'fill-amber-400'
                                  : ''
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleTogglePinEntry(entry)}
                            aria-label={entry.pinned ? 'Unpin entry' : 'Pin entry'}
                            title={entry.pinned ? 'Pinned' : 'Pin to favorites'}
                            className={`p-1.5 transition cursor-pointer ${
                              entry.pinned
                                ? 'text-sanctuary-amber'
                                : 'text-[#9DB0B5] hover:text-sanctuary-deep'
                            }`}
                          >
                            <Pin className={`w-4 h-4 ${entry.pinned ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEntryId(entry.id);
                              setEditTitle(entry.title);
                              setEditBody(entry.content);
                            }}
                            aria-label="Edit entry"
                            className="p-1.5 text-[#7D979E] hover:text-sanctuary-deep cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            aria-label="Delete entry"
                            className="p-1.5 text-[#7D979E] hover:text-sanctuary-amber-dark cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2.5 pt-1">
                          {isChapter && (
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full rounded-xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2 text-sm font-semibold text-sanctuary-deep"
                            />
                          )}
                          <textarea
                            rows={3}
                            value={editBody}
                            onChange={(e) => setEditBody(e.target.value)}
                            className="w-full rounded-xl border border-sanctuary-mist bg-white px-3.5 py-2 text-sm text-sanctuary-deep leading-relaxed"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingEntryId(null)}
                              className="px-3 py-1.5 text-xs font-semibold text-sanctuary-muted cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEntryEdit(entry)}
                              className="rounded-xl bg-sanctuary-deep text-sanctuary-light px-4 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="text-sm sm:text-[15px] text-[#284954] leading-relaxed whitespace-pre-wrap">
                            {entry.content}
                          </p>
                          {entry.aiReflection && (
                            <p className="text-xs sm:text-sm text-sanctuary-pine pt-1 leading-relaxed">
                              <strong className="font-semibold">Anbu:</strong> {entry.aiReflection}
                            </p>
                          )}
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
          TAB 2: WIN WALL & MEMORY
      ═══════════════════════════════════════════════════════ */}
      {activeTab === 'wins' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Side: Win Wall */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-2xl font-semibold text-sanctuary-deep">Win Wall</h2>
              <span className="text-xs text-sanctuary-subtle tabular-nums">
                {wins.length} {wins.length === 1 ? 'win' : 'wins'}
              </span>
            </div>

            <form
              onSubmit={handleAddWinSubmit}
              className="rounded-2xl bg-white border border-sanctuary-border p-2 flex items-center gap-2 focus-within:border-sanctuary-pine transition"
            >
              <input
                type="text"
                value={newWinText}
                onChange={(e) => setNewWinText(e.target.value)}
                placeholder="Add a win, milestone, or tough day you beat..."
                aria-label="Add a win to Win Wall"
                className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-sanctuary-deep placeholder:text-[#7D979E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={newWinText.trim().length < 2}
                aria-label="Add win"
                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            {wins.length === 0 ? (
              <p className="text-sm text-sanctuary-subtle py-2">
                Completed quests, journal breakthroughs, and proud moments land here automatically — and Anbu uses them whenever you ask “Am I doing good?”.
              </p>
            ) : (
              <div className="space-y-3">
                {wins.map((w) => {
                  const pillarLabel = pillarNameById[normalizePillarId(w.pillar)] || w.pillar;
                  return (
                    <article
                      key={w.id}
                      className="rounded-2xl bg-white border border-sanctuary-border px-4 py-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-sanctuary-paper border border-[#E5DDD0] flex items-center justify-center shrink-0 mt-0.5">
                          <Trophy className="w-4 h-4 text-sanctuary-amber" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-sanctuary-deep leading-snug">
                            {w.title}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2 text-xs text-sanctuary-subtle">
                            <span className="inline-flex items-center rounded-lg bg-sanctuary-tint text-[#2D5F66] px-2 py-0.5 text-[11px] font-semibold">
                              {pillarLabel}
                            </span>
                            <span className="tabular-nums">{formatShortDate(w.date)}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteReceipt(w.id)}
                        aria-label="Delete win"
                        className="p-1.5 text-[#A4B7BC] hover:text-sanctuary-amber-dark cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Side: What SIVAM Remembers (Compact Removable Pill Tags) */}
          <section className="lg:col-span-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-2xl font-semibold text-sanctuary-deep">
                What Anbu Remembers
              </h2>
              <span className="text-xs text-sanctuary-subtle tabular-nums">{db.memories.length}</span>
            </div>

            <form
              onSubmit={handleAddMemorySubmit}
              className="rounded-2xl bg-white border border-sanctuary-border p-2 flex items-center gap-2 focus-within:border-sanctuary-pine transition"
            >
              <input
                type="text"
                value={newMemoryText}
                onChange={(e) => setNewMemoryText(e.target.value)}
                placeholder="Add people, goals, or inside jokes..."
                aria-label="Add something for Anbu to remember"
                className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-sanctuary-deep placeholder:text-[#7D979E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={newMemoryText.trim().length < 2}
                aria-label="Add memory"
                className="min-h-[38px] inline-flex items-center justify-center rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3 text-xs font-semibold cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {db.memories.length === 0 ? (
              <p className="text-sm text-sanctuary-subtle py-1">
                No memories pinned yet — add a person, goal, or inside joke above, or let Anbu pick them up automatically from your Story.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {db.memories.map((mem) => {
                  const isEditing = editingMemoryId === mem.id;
                  if (isEditing) {
                    return (
                      <div
                        key={mem.id}
                        className="w-full flex items-center gap-1.5 rounded-2xl bg-white border border-sanctuary-pine px-3 py-1.5"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={editMemoryText}
                          onChange={(e) => setEditMemoryText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveMemoryEdit(mem.id);
                            } else if (e.key === 'Escape') {
                              setEditingMemoryId(null);
                            }
                          }}
                          className="flex-1 min-w-0 text-xs sm:text-sm text-sanctuary-deep focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveMemoryEdit(mem.id)}
                          aria-label="Save memory"
                          className="p-1 text-sanctuary-pine hover:text-sanctuary-deep cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMemoryId(null)}
                          aria-label="Cancel edit"
                          className="p-1 text-sanctuary-subtle hover:text-sanctuary-deep cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  }

                  const isLessonMem = /^lesson learned:/i.test(mem.text);
                  return (
                    <span
                      key={mem.id}
                      className={`inline-flex items-center gap-1.5 max-w-full rounded-full border pl-3 pr-2 py-1.5 text-xs sm:text-[13px] font-medium transition ${
                        isLessonMem
                          ? 'bg-[#EEF6F6] border-[#9EC5C9] text-sanctuary-deep'
                          : 'bg-sanctuary-paper border-sanctuary-border hover:border-sanctuary-pine text-sanctuary-deep'
                      }`}
                    >
                      {isLessonMem && (
                        <BookMarked className="w-3.5 h-3.5 text-sanctuary-pine shrink-0" />
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMemoryId(mem.id);
                          setEditMemoryText(mem.text);
                        }}
                        title="Click to edit"
                        className="text-left truncate max-w-[240px] sm:max-w-[280px] cursor-pointer"
                      >
                        {mem.text}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(mem.id)}
                        aria-label={`Remove memory: ${mem.text}`}
                        className="p-0.5 rounded-full text-sanctuary-subtle hover:text-sanctuary-amber-dark hover:bg-white/70 transition cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
          TAB 3: LIVING USER PERSONA FILE (user_persona)
      ═══════════════════════════════════════════════════════ */}
      {activeTab === 'persona' && (
        <div className="space-y-6">
          {/* Header & Export Card */}
          <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-serif text-2xl font-semibold text-sanctuary-deep">
                    user_persona
                  </h2>
                  <span className="text-xs font-semibold text-sanctuary-pine bg-sanctuary-tint border border-sanctuary-mist rounded-lg px-2 py-0.5 tabular-nums">
                    {totalPersonaNotes} {totalPersonaNotes === 1 ? 'note' : 'notes'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-sanctuary-muted leading-relaxed max-w-2xl">
                  Anbu quietly learns your situation, lifestyle, career, goals, and insecurities through casual chats — never like a Q&amp;A — and uses this sparingly when you genuinely need a friend to push you toward your better self.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadPersonaFile}
                  className="inline-flex items-center gap-1.5 min-h-[38px] rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3.5 py-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download user_persona.json</span>
                </button>

                {totalPersonaNotes > 0 && !confirmClearPersona && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearPersona(true)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] rounded-xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-muted hover:text-sanctuary-amber-dark px-3 py-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}

                {confirmClearPersona && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-amber bg-sanctuary-paper px-2.5 py-1.5">
                    <span className="text-xs font-semibold text-sanctuary-deep">Reset file?</span>
                    <button
                      type="button"
                      onClick={() => void handleClearPersona()}
                      className="rounded-lg bg-sanctuary-amber text-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearPersona(false)}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-sanctuary-muted cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                )}
              </div>
            </div>

            {personaSavedNotice && (
              <p className="text-xs font-semibold text-sanctuary-pine">{personaSavedNotice}</p>
            )}

            {/* Editable Snapshot Summary */}
            <form onSubmit={handleSavePersonaSummary} className="space-y-2 pt-1">
              <label
                htmlFor="user-persona-summary"
                className="block text-xs font-semibold text-sanctuary-muted"
              >
                Overall Snapshot
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  id="user-persona-summary"
                  rows={2}
                  maxLength={320}
                  value={personaSummaryDraft}
                  onChange={(e) => setPersonaSummaryDraft(e.target.value)}
                  placeholder="Anbu will refine a 1–2 line snapshot of where you are and what you're building as you talk — or write your own anytime..."
                  className="flex-1 rounded-2xl border border-sanctuary-border bg-sanctuary-paper/70 px-3.5 py-2.5 text-xs sm:text-sm text-sanctuary-deep placeholder:text-[#7D979E] focus:outline-none focus:border-sanctuary-pine focus:bg-white transition resize-none"
                />
                <button
                  type="submit"
                  disabled={personaSummaryDraft.trim() === persona.summary.trim()}
                  className="self-end sm:self-stretch min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-sanctuary-pine hover:bg-sanctuary-accent-hover disabled:opacity-40 text-white px-4 py-2 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Snapshot</span>
                </button>
              </div>
            </form>
          </section>

          {/* 8 Persona Sections Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PERSONA_SECTIONS_META.map((sec) => {
              const items = persona[sec.key];
              const draft = personaSectionDrafts[sec.key] || '';
              return (
                <section
                  key={sec.key}
                  className="rounded-3xl bg-white border border-sanctuary-border p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-serif text-lg font-semibold text-sanctuary-deep">
                        {sec.label}
                      </h3>
                      <span className="text-[11px] font-semibold text-sanctuary-subtle tabular-nums">
                        {items.length}/12
                      </span>
                    </div>

                    {items.length === 0 ? (
                      <p className="text-xs text-sanctuary-subtle leading-relaxed py-1">
                        Nothing captured yet — Anbu will pick this up organically over time, or add a note below.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {items.map((note, idx) => (
                          <li
                            key={`${sec.key}-${idx}`}
                            className="rounded-xl bg-sanctuary-paper/80 border border-[#E5DDD0] px-3 py-2 flex items-start justify-between gap-2 text-xs sm:text-[13px] text-sanctuary-deep leading-snug"
                          >
                            <span className="min-w-0 break-words">{note}</span>
                            <button
                              type="button"
                              onClick={() => void handleRemovePersonaInsight(sec.key, idx)}
                              aria-label={`Remove ${sec.label} note`}
                              className="p-0.5 text-sanctuary-subtle hover:text-sanctuary-amber-dark transition cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => void handleAddPersonaInsight(sec.key, e)}
                    className="rounded-xl bg-sanctuary-paper/70 border border-sanctuary-border px-2 py-1.5 flex items-center gap-1.5 focus-within:border-sanctuary-pine focus-within:bg-white transition"
                  >
                    <input
                      type="text"
                      value={draft}
                      maxLength={180}
                      onChange={(e) =>
                        setPersonaSectionDrafts((prev) => ({ ...prev, [sec.key]: e.target.value }))
                      }
                      placeholder={sec.placeholder}
                      aria-label={`Add note to ${sec.label}`}
                      className="flex-1 min-w-0 bg-transparent px-1.5 py-1 text-xs text-sanctuary-deep placeholder:text-[#7D979E] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={draft.trim().length < 2}
                      aria-label={`Add ${sec.label} note`}
                      className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light disabled:opacity-35 transition cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
