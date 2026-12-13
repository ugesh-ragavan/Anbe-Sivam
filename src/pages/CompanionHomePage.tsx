import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  PhoneOff,
  Square,
  Sparkles,
  BookOpen,
  Check,
  Info,
  Pause,
  Play,
  RotateCcw,
  ArrowUpRight,
  MessageSquare,
  X,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Zap,
} from 'lucide-react';
import type {
  AgenticActionNotice,
  AssistantState,
  AvatarEmoteEvent,
  AvatarEmoteType,
  AvatarEmotion,
  ChatImageAttachment,
  CompanionMode,
  ConversationLanguageMode,
  CopingExercise,
  FocusSprintSession,
  GameTimePresetId,
  GameTimeSession,
  LectureSession,
  MoodCheckIn,
  NavPage,
  ProactiveNudge,
  SivamDatabase,
  SivamMoodMode,
  TranscriptEntry,
  UserFeelingPreset,
} from '../types';
import { findExerciseByIdOrQuery } from '../data/exercises';
import { HerbaAvatar } from '../components/HerbaAvatar';
import { resolveAvatarAnimationState } from '../components/SivamRiveAvatar';
import { NextStepCard } from '../components/NextStepCard';
import { FocusSprintCard } from '../components/FocusSprintCard';
import { LecturePlayerCard, LectureTopicPicker } from '../components/LectureModeCard';
import { GameTimeCard, type GamePresenceUpdate } from '../components/GameTimeCard';
import {
  ANBU_QUICK_PULSES,
  DEFAULT_CORE_PILLARS,
  hasTamilScript,
  normalizeVoiceName,
  SIVAM_VOICE_OPTIONS,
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

export interface CompanionHomePageProps {
  db: SivamDatabase;
  mode: CompanionMode;
  onChangeMode: (mode: CompanionMode) => void;
  assistantState: AssistantState;
  statusDetail: string;
  avatarEmotion: AvatarEmotion;
  activeEmote?: AvatarEmoteEvent | null;
  selectedMoodMode: SivamMoodMode;
  onChangeMoodMode: (mood: SivamMoodMode) => void;
  selectedFeelingPreset: UserFeelingPreset;
  onChangeFeelingPreset: (preset: UserFeelingPreset) => void;
  lipSyncNonce: number;
  onTriggerLipSync: () => void;
  audioLevelRef: React.MutableRefObject<number>;
  voiceConnected: boolean;
  micMuted: boolean;
  userVoiceActive?: boolean;
  liveUserCaption?: string;
  liveBackgroundActions?: AgenticActionNotice[];
  isBusy: boolean;
  liveDraftText?: string;
  amnesiaOverlay?: { phase: 'confused' | 'waking'; text: string } | null;
  onDismissAmnesiaOverlay?: () => void;
  proactiveNudge?: ProactiveNudge | null;
  onApplyProactiveNudge?: (nudge: ProactiveNudge) => void;
  onDismissProactiveNudge?: (id: string) => void;
  activeFocusSprint?: FocusSprintSession | null;
  onCompleteFocusSprint?: (sprintId: string, taskTitle: string, pillar: string) => void;
  onCancelFocusSprint?: (sprintId: string) => void;
  lecturePickerOpen?: boolean;
  activeLecture?: LectureSession | null;
  suggestedLectureTopics?: string[];
  onCloseLecturePicker?: () => void;
  onStartLecture?: (topic: string, chaptersCount?: number) => void;
  onToggleLecturePause?: () => void;
  onSelectLectureChapter?: (index: number) => void;
  onStopLecture?: () => void;
  onOpenLecturePicker?: () => void;
  gameSession?: GameTimeSession;
  onSelectGame?: (gameId: GameTimePresetId | null, customName?: string) => void;
  onStartCustomChatGame?: (gameName: string) => void;
  onCloseGameTime?: () => void;
  onTriggerEmote?: (emote: AvatarEmoteType) => void;
  onSpeakShortReaction?: (line: string) => void;
  onGamePresenceChange?: (presence: GamePresenceUpdate) => void;
  transcript: TranscriptEntry[];
  onStartVoice: () => void;
  onStopVoice: () => void;
  onToggleMicMute: () => void;
  onToggleSpeakResponses: () => void;
  onChangeVoice?: (voiceName: string) => void;
  onChangeConversationMode?: (mode: ConversationLanguageMode) => void;
  onInterrupt: () => void;
  onSendMessage: (
    text: string,
    forcedMood?: SivamMoodMode,
    imageAttachment?: ChatImageAttachment | null
  ) => void;
  onUndoAgenticTask: (taskId: string, messageId: string) => void;
  onLogMood: (entry: Omit<MoodCheckIn, 'id' | 'createdAt'>) => Promise<void>;
  onSaveMessageToJournal?: (text: string) => Promise<void>;
  onCreateCustomStep: (title: string, detail: string) => void;
  onAcceptStep: (id: string) => void;
  onChangeStep: (id: string, title: string, detail: string) => void;
  onSkipStep: (id: string) => void;
  onCompleteStep: (id: string) => void;
  onToggleSaveStep: (id: string) => void;
  onDeleteStep: (id: string) => void;
  onStartExercise: (exercise: CopingExercise) => void;
  isGuidingExercise?: boolean;
  onToggleReducedMotion?: () => void;
  onNavigate: (page: NavPage) => void;
  onOpenCrisisHelp: () => void;
}

function getBestFriendGreeting(displayName: string): { headline: string; subtitle: string } {
  const hour = new Date().getHours();
  if (hour < 12) {
    return {
      headline: `Morning, ${displayName}!`,
      subtitle: 'What’s the vibe today — honest advice, a quick game, a Tamil song, or sorting something out together?',
    };
  }
  if (hour < 17) {
    return {
      headline: `Hey ${displayName}!`,
      subtitle: 'What’s on your mind? Ask me anything, let me draft a message for you, or let’s just hang out.',
    };
  }
  return {
    headline: `Hey ${displayName}, how was today?`,
    subtitle: 'Tell me the good, the annoying, or whatever you’re thinking about — I’m here for all of it.',
  };
}

/** Resize & sanitize uploaded user image on an offscreen canvas so uploads stay fast & safe */
async function prepareImageAttachment(file: File): Promise<ChatImageAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a photo (JPEG, PNG, or WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Photo is over 10MB — please pick a smaller image.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported image format.'));
    el.src = rawDataUrl;
  });

  const maxDim = 1280;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing unavailable in this browser.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const mimeType: ChatImageAttachment['mimeType'] = 'image/jpeg';
  const compressedDataUrl = canvas.toDataURL(mimeType, 0.82);
  const commaIdx = compressedDataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? compressedDataUrl.slice(commaIdx + 1) : '';

  return {
    id: `img-${Date.now()}`,
    mimeType,
    base64Data,
    previewDataUrl: compressedDataUrl,
    fileName: file.name,
  };
}

export const CompanionHomePage: React.FC<CompanionHomePageProps> = ({
  db,
  assistantState,
  statusDetail,
  avatarEmotion,
  activeEmote = null,
  selectedMoodMode,
  lipSyncNonce,
  audioLevelRef,
  voiceConnected,
  micMuted,
  userVoiceActive = false,
  liveUserCaption = '',
  liveBackgroundActions = [],
  isBusy,
  liveDraftText = '',
  amnesiaOverlay = null,
  onDismissAmnesiaOverlay,
  proactiveNudge = null,
  onApplyProactiveNudge,
  onDismissProactiveNudge,
  activeFocusSprint = null,
  onCompleteFocusSprint,
  onCancelFocusSprint,
  lecturePickerOpen = false,
  activeLecture = null,
  suggestedLectureTopics = [],
  onCloseLecturePicker,
  onStartLecture,
  onToggleLecturePause,
  onSelectLectureChapter,
  onStopLecture,
  onOpenLecturePicker,
  gameSession = { active: false, gameId: null },
  onSelectGame,
  onStartCustomChatGame,
  onCloseGameTime,
  onTriggerEmote,
  onSpeakShortReaction,
  onGamePresenceChange,
  transcript,
  onStartVoice,
  onStopVoice,
  onToggleMicMute,
  onToggleSpeakResponses,
  onChangeVoice,
  onChangeConversationMode,
  onInterrupt,
  onSendMessage,
  onUndoAgenticTask,
  onSaveMessageToJournal,
  onAcceptStep,
  onChangeStep,
  onSkipStep,
  onCompleteStep,
  onToggleSaveStep,
  onDeleteStep,
  onStartExercise,
  isGuidingExercise = false,
  onNavigate,
  onOpenCrisisHelp,
}) => {
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<ChatImageAttachment | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);
  const activeConversationMode: ConversationLanguageMode =
    db.settings.conversationMode ||
    (db.settings.speechLanguage === 'ta-IN'
      ? 'ta'
      : db.settings.speechLanguage === 'en-IN' || db.settings.speechLanguage === 'en-US'
      ? 'en'
      : 'auto');
  const dictateLang: 'en-IN' | 'ta-IN' =
    activeConversationMode === 'ta' ? 'ta-IN' : 'en-IN';

  const handleCycleConversationLanguage = () => {
    const order: ConversationLanguageMode[] = ['auto', 'en', 'ta', 'tanglish'];
    const idx = order.indexOf(activeConversationMode);
    const next = order[(idx + 1) % order.length];
    onChangeConversationMode?.(next);
  };
  const [savedJournalMsgId, setSavedJournalMsgId] = useState<string | null>(null);
  const [avatarPaused, setAvatarPaused] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const quickPulseRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const activePillars = db.pillars && db.pillars.length > 0 ? db.pillars : DEFAULT_CORE_PILLARS;
  const resolvePillarLabel = (pillarId?: string): string => {
    if (!pillarId) return 'My Life';
    const match = activePillars.find((p) => p.id === pillarId.toLowerCase());
    if (match) return match.name;
    return pillarId.charAt(0).toUpperCase() + pillarId.slice(1);
  };

  const activeAnimationState = resolveAvatarAnimationState({
    assistantState,
    paused: avatarPaused,
    isGuidingExercise,
    isLoading: isBusy && assistantState === 'idle',
  });

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop error
      }
    };
  }, []);

  useEffect(() => {
    if (chatDrawerOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcript.length, isBusy, liveDraftText, db.nextSteps.length, chatDrawerOpen]);

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    try {
      const prepared = await prepareImageAttachment(file);
      setAttachedImage(prepared);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Could not attach image.');
    }
  };

  const toggleWebSpeechDictation = () => {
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
      onStartVoice();
      return;
    }

    try {
      const rec = new RecCtor();
      rec.lang = dictateLang;
      rec.interimResults = true;
      rec.continuous = false;
      const prefix = inputText.trim() ? `${inputText.trim()} ` : '';
      rec.onresult = (ev) => {
        let combined = '';
        for (let i = 0; i < ev.results.length; i++) {
          combined += ev.results[i]?.[0]?.transcript || '';
        }
        if (combined.trim()) {
          setInputText(`${prefix}${combined.trim()}`);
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
      rec.start();
    } catch {
      setDictating(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputText.trim();
    if ((!cleaned && !attachedImage) || isBusy) return;
    if (dictating && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setDictating(false);
    }
    const imageToSend = attachedImage;
    setInputText('');
    setAttachedImage(null);
    setImageError(null);
    setAvatarPaused(false);
    onSendMessage(cleaned, undefined, imageToSend);
  };

  const scrollQuickPulses = (dir: -1 | 1) => {
    quickPulseRef.current?.scrollBy({ left: dir * 220, behavior: 'smooth' });
  };

  const launchExerciseById = (exerciseId: string) => {
    const found = findExerciseByIdOrQuery(exerciseId);
    if (found) onStartExercise(found);
  };

  const activeStepInChat = db.nextSteps.find(
    (s) => s.status === 'offered' || s.status === 'accepted'
  );

  const hasUserSpoken = transcript.some((m) => m.role === 'user');
  const showActiveSprintOnly = Boolean(
    !chatDrawerOpen &&
      activeFocusSprint &&
      activeFocusSprint.status !== 'cancelled' &&
      onCompleteFocusSprint
  );
  const hasStageOverlay = Boolean(
    !chatDrawerOpen &&
      (gameSession.active ||
        activeLecture ||
        lecturePickerOpen ||
        showActiveSprintOnly ||
        amnesiaOverlay)
  );

  const displayName = (db.profile.name || 'Friend').trim();
  const greeting = getBestFriendGreeting(displayName);
  const voiceDisplayLang =
    activeConversationMode === 'ta'
      ? 'தமிழ்'
      : activeConversationMode === 'tanglish'
      ? 'Tanglish'
      : activeConversationMode === 'en'
      ? 'English'
      : 'Auto';

  const formatActionSummary = (act: AgenticActionNotice): { text: string; destination: NavPage } => {
    const pillarLabel = resolvePillarLabel(act.pillar);
    switch (act.kind) {
      case 'quest':
      case 'task':
        return {
          text: `Added quest (${pillarLabel}): “${act.taskTitle}”`,
          destination: 'life',
        };
      case 'goal_created':
      case 'pillar':
        return {
          text: `Added goal (${pillarLabel}): “${act.taskTitle}”`,
          destination: 'life',
        };
      case 'goal_completed':
        return {
          text: `Goal completed (${pillarLabel}): “${act.taskTitle}”`,
          destination: 'life',
        };
      case 'win':
        return {
          text: `Saved to Win Wall: “${act.taskTitle}”`,
          destination: 'journal',
        };
      case 'memory':
        return {
          text: `Remembered: “${act.taskTitle}”`,
          destination: 'journal',
        };
      case 'journal':
        return {
          text: `Saved to Story: “${act.taskTitle}”`,
          destination: 'journal',
        };
      case 'mood':
        return {
          text: `Logged check-in: ${act.taskTitle}`,
          destination: 'journal',
        };
      default:
        return {
          text: `Updated My Life: “${act.taskTitle}”`,
          destination: 'life',
        };
    }
  };

  const renderSingleActionPill = (
    act: AgenticActionNotice,
    messageId: string,
    darkSurface: boolean,
    idx: number
  ) => {
    const { text, destination } = formatActionSummary(act);
    return (
      <div
        key={`${act.taskId}-${idx}`}
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs border ${
          darkSurface
            ? 'bg-white/6 border-sanctuary-mist/20'
            : 'bg-sanctuary-paper border-sanctuary-deep/12'
        }`}
      >
        <span
          className={`inline-flex items-center gap-1.5 min-w-0 ${
            act.undone
              ? darkSurface
                ? 'line-through text-sanctuary-mist/60'
                : 'line-through text-sanctuary-muted'
              : darkSurface
              ? 'font-semibold text-sanctuary-dew'
              : 'font-semibold text-sanctuary-deep'
          }`}
        >
          <Sparkles
            className={`w-3.5 h-3.5 shrink-0 ${
              darkSurface ? 'text-sanctuary-dew' : 'text-sanctuary-pine'
            }`}
          />
          <span className="truncate">{text}</span>
        </span>
        {!act.undone ? (
          <span className="inline-flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(destination)}
              className={`inline-flex items-center gap-0.5 font-semibold hover:underline cursor-pointer ${
                darkSurface ? 'text-sanctuary-light' : 'text-sanctuary-pine'
              }`}
            >
              <span>View</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onUndoAgenticTask(act.taskId, messageId)}
              className={`inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer ${
                darkSurface ? 'text-[#F3B7A2]' : 'text-sanctuary-amber'
              }`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Undo</span>
            </button>
          </span>
        ) : (
          <span className={`text-[11px] ${darkSurface ? 'text-sanctuary-mist/60' : 'text-sanctuary-muted'}`}>
            Undone
          </span>
        )}
      </div>
    );
  };

  const renderAgenticBadges = (entry: TranscriptEntry, darkSurface: boolean) => {
    const actions =
      entry.agenticActions && entry.agenticActions.length > 0
        ? entry.agenticActions
        : entry.agenticAction
        ? [entry.agenticAction]
        : [];
    if (actions.length === 0) return null;

    return (
      <div
        className={`mt-2.5 pt-2 border-t space-y-1.5 ${
          darkSurface ? 'border-sanctuary-mist/20' : 'border-sanctuary-border/80'
        }`}
      >
        {actions.map((act, idx) => renderSingleActionPill(act, entry.id, darkSurface, idx))}
      </div>
    );
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-2 sm:gap-3 p-2 sm:p-2.5 md:p-0 overflow-hidden">
      {/* ── 1. FULL-HEIGHT HERO SANCTUARY STAGE ── */}
      <section className="flex-1 min-h-0 sivam-hero-shell rounded-2xl sm:rounded-3xl border border-sanctuary-mist/20 relative overflow-hidden flex flex-col">
        {/* Top Greeting & Minimal Control Row */}
        <header
          className={`px-3.5 sm:px-7 pb-1 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-3 z-10 shrink-0 ${
            hasStageOverlay ? 'pt-2.5 sm:pt-6' : 'pt-3.5 sm:pt-6'
          }`}
        >
          <div className="flex items-start justify-between gap-2 sm:block min-w-0">
            <div className="min-w-0">
              <h1
                className={`font-extrabold tracking-tight text-sanctuary-light leading-tight ${
                  hasStageOverlay ? 'text-base sm:text-3xl' : 'text-xl sm:text-3xl'
                }`}
              >
                {greeting.headline}
              </h1>
              <p
                className={`mt-0.5 sm:mt-1 text-[11px] sm:text-sm text-sanctuary-mist/90 ${
                  hasStageOverlay ? 'hidden sm:block' : ''
                }`}
              >
                {greeting.subtitle}
              </p>
            </div>

            {/* Mobile-only Stop / Pause controls beside greeting */}
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              {(assistantState === 'speaking' || isBusy) && (
                <button
                  type="button"
                  onClick={onInterrupt}
                  title="Stop current response"
                  className="inline-flex items-center gap-1 rounded-xl bg-sanctuary-amber/25 hover:bg-sanctuary-amber/40 border border-sanctuary-amber/55 px-2 py-1.5 text-[11px] font-semibold text-sanctuary-light transition cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (assistantState === 'speaking' || isBusy) {
                    onInterrupt();
                  }
                  setAvatarPaused((p) => !p);
                }}
                aria-pressed={avatarPaused}
                title={avatarPaused ? 'Resume avatar motion' : 'Pause avatar motion'}
                className={`inline-flex items-center justify-center rounded-xl p-1.5 text-xs font-semibold border transition cursor-pointer ${
                  avatarPaused
                    ? 'bg-sanctuary-dew text-sanctuary-deep border-sanctuary-dew'
                    : 'bg-black/20 border-sanctuary-mist/20 text-sanctuary-mist hover:text-sanctuary-light hover:bg-black/30'
                }`}
              >
                {avatarPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Mobile-only compact Voice + Language bar (frees up bottom composer bar on mobile) */}
          <div className="flex sm:hidden items-center gap-1.5 flex-wrap">
            <div className="inline-flex items-center gap-1 rounded-xl bg-black/20 border border-sanctuary-mist/20 px-2.5 py-1 text-[11px] text-sanctuary-mist/90">
              <label htmlFor="anbu-mobile-voice-select" className="text-[11px] text-sanctuary-mist/75">
                Voice:
              </label>
              <select
                id="anbu-mobile-voice-select"
                aria-label="Change Anbu voice"
                value={normalizeVoiceName(db.settings.voiceName)}
                onChange={(e) => onChangeVoice?.(e.target.value)}
                className="bg-transparent font-semibold text-sanctuary-light text-[11px] focus:outline-none cursor-pointer pr-0.5"
              >
                {SIVAM_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id} className="bg-[#1C3B47] text-sanctuary-light">
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleCycleConversationLanguage}
              title="Switch Anbu conversation & voice language (Auto / English / தமிழ் / Tanglish)"
              className={`inline-flex items-center rounded-xl bg-black/20 hover:bg-white/12 border border-sanctuary-mist/20 px-2.5 py-1 text-[11px] font-semibold text-sanctuary-dew transition cursor-pointer whitespace-nowrap ${
                activeConversationMode === 'ta' ? 'font-tamil' : ''
              }`}
            >
              {activeConversationMode === 'ta'
                ? 'தமிழ்'
                : activeConversationMode === 'tanglish'
                ? 'Tanglish'
                : activeConversationMode === 'en'
                ? 'EN'
                : 'Auto'}
            </button>
          </div>

          {/* Desktop / Tablet controls (preserved verbatim) */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 rounded-xl bg-black/20 border border-sanctuary-mist/20 px-2.5 py-1 text-xs text-sanctuary-mist/90">
              <label htmlFor="anbu-quick-voice-select" className="text-[11px] text-sanctuary-mist/75">
                Voice:
              </label>
              <select
                id="anbu-quick-voice-select"
                aria-label="Change Anbu voice"
                value={normalizeVoiceName(db.settings.voiceName)}
                onChange={(e) => onChangeVoice?.(e.target.value)}
                className="bg-transparent font-semibold text-sanctuary-light text-xs focus:outline-none cursor-pointer pr-1"
              >
                {SIVAM_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id} className="bg-[#1C3B47] text-sanctuary-light">
                    {v.label}
                  </option>
                ))}
              </select>
              <span className="text-sanctuary-mist/45">·</span>
              <span className={`text-[11px] ${dictateLang === 'ta-IN' ? 'font-tamil' : ''}`}>
                {voiceDisplayLang}
              </span>
            </div>

            {(assistantState === 'speaking' || isBusy) && (
              <button
                type="button"
                onClick={onInterrupt}
                title="Stop current response"
                className="inline-flex items-center gap-1 rounded-xl bg-sanctuary-amber/25 hover:bg-sanctuary-amber/40 border border-sanctuary-amber/55 px-2.5 py-1.5 text-xs font-semibold text-sanctuary-light transition cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (assistantState === 'speaking' || isBusy) {
                  onInterrupt();
                }
                setAvatarPaused((p) => !p);
              }}
              aria-pressed={avatarPaused}
              title={avatarPaused ? 'Resume avatar motion' : 'Pause avatar motion'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                avatarPaused
                  ? 'bg-sanctuary-dew text-sanctuary-deep border-sanctuary-dew'
                  : 'bg-black/20 border-sanctuary-mist/20 text-sanctuary-mist hover:text-sanctuary-light hover:bg-black/30'
              }`}
            >
              {avatarPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{avatarPaused ? 'Resume' : 'Pause'}</span>
            </button>
          </div>
        </header>

        {/* Proactive Pattern & Overload Intelligence Banner (1 smart, friend-like nudge) */}
        {proactiveNudge && !voiceConnected && !chatDrawerOpen && !hasStageOverlay && (
          <div className="px-3 sm:px-7 pt-2 z-10 shrink-0">
            <div className="max-w-2xl rounded-2xl bg-[#132C35]/85 backdrop-blur-md border border-sanctuary-dew/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-lg">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <span className="mt-0.5 h-6 w-6 rounded-lg bg-sanctuary-dew/15 text-sanctuary-dew flex items-center justify-center shrink-0">
                  <Zap className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-dew">
                    {proactiveNudge.eyebrow}
                  </p>
                  <p className="text-xs text-sanctuary-light/95 leading-snug mt-0.5">
                    {proactiveNudge.message}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onApplyProactiveNudge?.(proactiveNudge)}
                  className="rounded-xl bg-sanctuary-dew text-sanctuary-deep px-3 py-1.5 text-xs font-bold hover:opacity-95 transition cursor-pointer whitespace-nowrap"
                >
                  {proactiveNudge.actionLabel}
                </button>
                <button
                  type="button"
                  onClick={() => onDismissProactiveNudge?.(proactiveNudge.id)}
                  aria-label="Dismiss proactive nudge"
                  className="p-1.5 rounded-lg text-sanctuary-mist/70 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dominant Centered Floating 2D / Rive Avatar Canvas */}
        <div
          className={`flex items-center justify-center px-2.5 sm:px-4 min-h-0 overflow-hidden ${
            hasStageOverlay
              ? 'flex-1 min-h-[108px] sm:min-h-[170px] pt-0.5 pb-0.5'
              : 'flex-1 pb-2 sm:pb-4'
          }`}
        >
          <HerbaAvatar
            state={assistantState}
            animationState={activeAnimationState}
            statusDetail={statusDetail}
            style={db.settings.avatarStyle}
            emotion={avatarEmotion}
            activeEmote={activeEmote}
            moodMode={selectedMoodMode}
            micMuted={micMuted}
            voiceMuted={!db.settings.speakResponses}
            reducedMotion={Boolean(db.settings.reducedMotion)}
            rivUrl={db.settings.customRivUrl || ''}
            audioLevelRef={audioLevelRef}
            previewTalkNonce={lipSyncNonce}
            size={hasStageOverlay ? 210 : 360}
            responsive
          />
        </div>

        {/* Anbu Blank-Slate "Memory Loss Patient" Awakening Stage Bubble */}
        {!chatDrawerOpen && amnesiaOverlay && (
          <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:px-6 sm:pb-4 sm:pr-24 w-full flex justify-center sm:justify-start">
            <div
              className={`max-w-lg w-full max-h-[44dvh] overflow-y-auto overscroll-contain rounded-2xl backdrop-blur-md px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-2xl border transition-all duration-300 ${
                amnesiaOverlay.phase === 'confused'
                  ? 'bg-[#172B36]/95 border-amber-300/45 text-sanctuary-light'
                  : 'bg-[#14333B]/95 border-sanctuary-dew/45 text-sanctuary-light'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    amnesiaOverlay.phase === 'confused' ? 'text-amber-300' : 'text-sanctuary-dew'
                  }`}
                >
                  {amnesiaOverlay.phase === 'confused'
                    ? 'Memory Wiped · Blank Slate'
                    : 'Anbu Rebooted · Fresh Start'}
                </span>
                {onDismissAmnesiaOverlay && (
                  <button
                    type="button"
                    onClick={onDismissAmnesiaOverlay}
                    aria-label="Dismiss message"
                    className="p-1 rounded-lg text-sanctuary-mist/70 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-sanctuary-light/95 font-medium">
                “{amnesiaOverlay.text}”
              </p>
            </div>
          </div>
        )}

        {/* Dedicated Unobstructed Game Time Dock (fits full-width on mobile, cleanly below Anbu) */}
        {!chatDrawerOpen &&
          !activeLecture &&
          !lecturePickerOpen &&
          gameSession.active &&
          onSelectGame &&
          onStartCustomChatGame &&
          onCloseGameTime && (
            <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:px-6 sm:pb-4 sm:pr-24 w-full flex justify-center sm:justify-start">
              <GameTimeCard
                selectedGame={gameSession.gameId}
                customGameName={gameSession.customGameName}
                voiceEnabled={db.settings.speakResponses}
                conversationMode={activeConversationMode}
                onSelectGame={onSelectGame}
                onStartCustomChatGame={(name) => {
                  onStartCustomChatGame(name);
                  setChatDrawerOpen(true);
                }}
                onTriggerEmote={(em) => onTriggerEmote?.(em)}
                onSpeakShortReaction={onSpeakShortReaction}
                onGamePresenceChange={onGamePresenceChange}
                onClose={onCloseGameTime}
              />
            </div>
          )}

        {/* Flex-Docked Stage Overlays: Lecture Mode / Active Focus Sprint (never clipped on mobile) */}
        {!chatDrawerOpen && (
          <>
            {activeLecture && onToggleLecturePause && onSelectLectureChapter && onStopLecture ? (
              <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:px-6 sm:pb-4 sm:pr-24 w-full flex justify-center sm:justify-start">
                <LecturePlayerCard
                  session={activeLecture}
                  onTogglePause={onToggleLecturePause}
                  onSelectChapter={onSelectLectureChapter}
                  onStop={onStopLecture}
                  onAskQuestion={(chapterTitle) => {
                    if (activeLecture.status === 'playing') {
                      onToggleLecturePause();
                    }
                    setInputText(`About "${chapterTitle}": `);
                    setChatDrawerOpen(true);
                  }}
                  onNewTopic={() => {
                    onStopLecture();
                    onOpenLecturePicker?.();
                  }}
                />
              </div>
            ) : lecturePickerOpen && onStartLecture && onCloseLecturePicker ? (
              <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:px-6 sm:pb-4 sm:pr-24 w-full flex justify-center sm:justify-start">
                <LectureTopicPicker
                  suggestedTopics={suggestedLectureTopics}
                  onStartLecture={(topic, count) => onStartLecture(topic, count)}
                  onClose={onCloseLecturePicker}
                />
              </div>
            ) : showActiveSprintOnly && activeFocusSprint && onCompleteFocusSprint ? (
              <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:px-6 sm:pb-4 sm:pr-24 w-full flex justify-center sm:justify-start">
                <div className="pointer-events-auto max-w-xl w-full max-h-[52dvh] overflow-y-auto overscroll-contain rounded-2xl bg-[#163039]/92 backdrop-blur-md border border-sanctuary-mist/25 px-3 py-2.5 sm:px-4 sm:py-3 text-sanctuary-light shadow-xl">
                  <FocusSprintCard
                    sprint={activeFocusSprint}
                    pillarLabel={resolvePillarLabel(activeFocusSprint.pillar)}
                    darkSurface
                    onComplete={onCompleteFocusSprint}
                    onCancel={onCancelFocusSprint}
                  />
                </div>
              </div>
            ) : null}
          </>
        )}

        {/* Floating Circular Chat Stream Toggle (moves cleanly out of the dock's way on mobile when a stage window is open) */}
        <button
          type="button"
          onClick={() => setChatDrawerOpen((open) => !open)}
          aria-expanded={chatDrawerOpen}
          aria-label={chatDrawerOpen ? 'Close conversation panel' : 'Open conversation panel'}
          title={chatDrawerOpen ? 'Close conversation' : 'Open conversation stream'}
          className={`absolute z-30 rounded-full bg-[#132931] hover:bg-[#1A3944] border border-sanctuary-mist/25 text-sanctuary-light shadow-xl flex items-center justify-center transition cursor-pointer ${
            hasStageOverlay && !chatDrawerOpen
              ? 'top-[42px] right-3 h-9 w-9 sm:top-auto sm:bottom-5 sm:right-5 sm:h-12 sm:w-12'
              : 'bottom-4 right-4 sm:bottom-5 sm:right-5 h-12 w-12'
          }`}
        >
          {chatDrawerOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <MessageSquare className={hasStageOverlay ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-5 h-5'} />
          )}
          {!chatDrawerOpen && hasUserSpoken && (
            <span
              className="absolute top-2 right-2 h-2 w-2 rounded-full bg-sanctuary-dew"
              aria-hidden="true"
            />
          )}
        </button>

        {/* Slide-Over Frosted Conversation Drawer inside the Hero Stage */}
        {chatDrawerOpen && (
          <div
            role="dialog"
            aria-label="Conversation stream"
            className="absolute inset-y-3 right-3 z-30 w-[calc(100%-1.5rem)] sm:w-[420px] md:w-[450px] rounded-2xl bg-sanctuary-paper/97 backdrop-blur-md text-sanctuary-ink border border-sanctuary-border shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="px-4 py-3 bg-white/85 border-b border-sanctuary-border flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-sm font-bold text-sanctuary-ink">Chat with Anbu</p>
                <p className="text-[11px] text-sanctuary-muted truncate">
                  Agentic AI best friend · English, தமிழ் &amp; Tanglish
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenCrisisHelp}
                  className="text-[11px] font-semibold text-crisis-red hover:underline cursor-pointer"
                >
                  Crisis help
                </button>
                <button
                  type="button"
                  onClick={() => setChatDrawerOpen(false)}
                  aria-label="Close conversation"
                  className="rounded-lg p-1.5 text-sanctuary-muted hover:text-sanctuary-ink hover:bg-sanctuary-dew/60 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3">
              {transcript.map((entry) => {
                const isUser = entry.role === 'user';
                const isSystem = entry.role === 'system';
                return (
                  <div
                    key={entry.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        entry.crisisFlag
                          ? 'bg-red-50 border border-red-200 text-red-950'
                          : isUser
                          ? 'bg-sanctuary-deep text-sanctuary-light'
                          : isSystem
                          ? 'bg-sanctuary-dew/65 border border-sanctuary-border text-sanctuary-ink text-xs'
                          : 'bg-white border border-sanctuary-border text-sanctuary-ink'
                      }`}
                    >
                      {entry.imagePreviewUrl && (
                        <img
                          src={entry.imagePreviewUrl}
                          alt="Shared with Anbu"
                          className="mb-2 max-h-44 w-auto rounded-xl object-cover border border-white/15"
                        />
                      )}

                      <p className={`whitespace-pre-wrap ${hasTamilScript(entry.text) ? 'font-tamil' : ''}`}>
                        {entry.text}
                      </p>

                      {entry.focusSprint && onCompleteFocusSprint && (
                        <FocusSprintCard
                          sprint={entry.focusSprint}
                          pillarLabel={resolvePillarLabel(entry.focusSprint.pillar)}
                          darkSurface={false}
                          onComplete={onCompleteFocusSprint}
                          onCancel={onCancelFocusSprint}
                        />
                      )}

                      {renderAgenticBadges(entry, false)}

                      <div
                        className={`mt-1.5 flex items-center justify-between gap-3 text-[10px] tabular-nums ${
                          isUser ? 'text-sanctuary-mist/85' : 'text-sanctuary-muted'
                        }`}
                      >
                        <span>
                          {isUser ? displayName : isSystem ? 'Notice' : 'Anbu · AI'} ·{' '}
                          {new Date(entry.timestamp).toLocaleTimeString([], {
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                        {isUser && onSaveMessageToJournal && entry.text.length >= 16 && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onSaveMessageToJournal(entry.text);
                              setSavedJournalMsgId(entry.id);
                              window.setTimeout(() => setSavedJournalMsgId(null), 2600);
                            }}
                            className="inline-flex items-center gap-1 underline hover:text-white transition cursor-pointer"
                          >
                            {savedJournalMsgId === entry.id ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Saved</span>
                              </>
                            ) : (
                              <>
                                <BookOpen className="w-3 h-3" />
                                <span>Save to journal</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {liveDraftText && (
                <div className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed bg-white/90 border border-sanctuary-border text-sanctuary-ink">
                    <p className="whitespace-pre-wrap">{liveDraftText}</p>
                    <p className="mt-1 text-[10px] text-sanctuary-pine">Anbu · speaking live</p>
                  </div>
                </div>
              )}

              {isBusy && !liveDraftText && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-white border border-sanctuary-border px-3.5 py-2 text-xs text-sanctuary-muted">
                    {statusDetail || 'Thinking with you...'}
                  </div>
                </div>
              )}

              {activeStepInChat && (
                <div className="pt-1">
                  <NextStepCard
                    step={activeStepInChat}
                    onAccept={onAcceptStep}
                    onChangeStep={onChangeStep}
                    onSkip={onSkipStep}
                    onComplete={onCompleteStep}
                    onToggleSave={onToggleSaveStep}
                    onDelete={onDeleteStep}
                    onLaunchExercise={launchExerciseById}
                  />
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Quiet Agentic Auto-Capture Hint */}
            <div className="px-4 py-2 bg-sanctuary-dew/45 border-t border-sanctuary-border flex items-center gap-1.5 text-[10px] text-sanctuary-muted shrink-0">
              <Info className="w-3 h-3 text-sanctuary-pine shrink-0" />
              <span>Quests, goals, wins &amp; memories sync automatically across My Life &amp; Story — always undoable.</span>
            </div>
          </div>
        )}
      </section>

      {/* ── 2. 2-ROW BOTTOM COMMAND DOCK (Quick Pulses + Show Anbu + Voice) ── */}
      <section className="shrink-0 sivam-command-bar rounded-2xl border border-sanctuary-mist/20 px-2.5 py-2 space-y-2 sm:px-4 sm:py-3 sm:space-y-2.5">
        {/* Attached Photo Preview Strip ("Show Anbu") */}
        {(attachedImage || imageError) && (
          <div className="flex items-center justify-between gap-2.5 rounded-xl bg-[#132931]/90 border border-sanctuary-dew/30 px-3 py-2">
            {attachedImage ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={attachedImage.previewDataUrl}
                  alt="Attached preview"
                  className="h-11 w-11 rounded-lg object-cover border border-sanctuary-mist/25 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-sanctuary-light truncate">
                    Show Anbu · {attachedImage.fileName || 'Photo ready'}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setInputText('Extract any tasks or reminders from this photo into My Life')}
                      className="text-[11px] font-medium text-sanctuary-dew hover:underline cursor-pointer"
                    >
                      Extract tasks
                    </button>
                    <span className="text-sanctuary-mist/40">·</span>
                    <button
                      type="button"
                      onClick={() => setInputText('Check this out and log it as a win if it looks good!')}
                      className="text-[11px] font-medium text-sanctuary-dew hover:underline cursor-pointer"
                    >
                      Share progress
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#F3B7A2]">{imageError}</p>
            )}
            <button
              type="button"
              onClick={() => {
                setAttachedImage(null);
                setImageError(null);
              }}
              aria-label="Remove attached photo"
              className="p-1 rounded-lg text-sanctuary-mist/75 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Row 1: Quick-Pulse Prompt Chips with Scroll Chevrons (hides on mobile when a stage window is open so it fits cleanly) */}
        <div
          className={`items-center gap-1.5 sm:gap-2 ${
            hasStageOverlay ? 'hidden sm:flex' : 'flex'
          }`}
        >
          <button
            type="button"
            onClick={() => scrollQuickPulses(-1)}
            aria-label="Scroll prompts left"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-black/20 hover:bg-black/30 border border-sanctuary-mist/15 text-sanctuary-mist hover:text-sanctuary-light transition cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={quickPulseRef}
            className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar"
          >
            {ANBU_QUICK_PULSES.map((pulse) => (
              <button
                key={pulse.label}
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setAvatarPaused(false);
                  onSendMessage(pulse.label);
                }}
                className="shrink-0 whitespace-nowrap rounded-xl bg-black/20 hover:bg-white/12 border border-sanctuary-mist/20 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-medium text-sanctuary-light transition cursor-pointer disabled:opacity-50"
              >
                {pulse.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => scrollQuickPulses(1)}
            aria-label="Scroll prompts right"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-black/20 hover:bg-black/30 border border-sanctuary-mist/15 text-sanctuary-mist hover:text-sanctuary-light transition cursor-pointer shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Row 2: Unified Message, Photo ("Show Anbu") & Voice Input Bar */}
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5 sm:gap-2">
          {/* Hidden Image Input for "Show Anbu" */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleImageFileChange}
            className="hidden"
          />

          {/* Language Toggle (Desktop bar — on mobile it lives cleanly in the top header) */}
          <button
            type="button"
            onClick={handleCycleConversationLanguage}
            title="Switch Anbu conversation & voice language (Auto / English / தமிழ் / Tanglish)"
            className="hidden sm:inline-flex items-center justify-center rounded-xl bg-black/20 hover:bg-white/12 border border-sanctuary-mist/20 px-3 py-2.5 text-xs font-semibold text-sanctuary-dew transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            {activeConversationMode === 'ta'
              ? 'தமிழ்'
              : activeConversationMode === 'tanglish'
              ? 'Tanglish'
              : activeConversationMode === 'en'
              ? 'EN'
              : 'Auto'}
          </button>

          {/* Show Anbu (Photo / Camera Attachment Button) */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isBusy}
            aria-label="Show Anbu a photo"
            title="Show Anbu a photo (notes, schedule, workout, meal, or project)"
            className={`inline-flex items-center justify-center rounded-xl h-10 w-10 sm:h-auto sm:w-auto sm:p-2.5 border transition cursor-pointer shrink-0 disabled:opacity-45 ${
              attachedImage
                ? 'bg-sanctuary-dew/20 border-sanctuary-dew text-sanctuary-dew'
                : 'bg-black/20 hover:bg-white/12 text-sanctuary-light border-sanctuary-mist/20'
            }`}
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          {/* Speech-to-Text Dictation Button (Desktop bar — hidden on mobile to keep input wide & uncluttered) */}
          <button
            type="button"
            onClick={toggleWebSpeechDictation}
            disabled={isBusy}
            aria-label={dictating ? 'Stop voice dictation' : 'Dictate message with microphone'}
            title={dictating ? 'Stop dictation' : `Speak to type (${voiceDisplayLang})`}
            className={`hidden sm:inline-flex items-center justify-center rounded-xl p-2.5 border transition cursor-pointer shrink-0 disabled:opacity-45 ${
              dictating
                ? 'bg-sanctuary-amber text-white border-sanctuary-amber animate-pulse'
                : 'bg-black/20 hover:bg-white/12 text-sanctuary-light border-sanctuary-mist/20'
            }`}
          >
            {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Clean Full-Width Text Input */}
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              dictating
                ? `Listening (${voiceDisplayLang})... speak now`
                : attachedImage
                ? 'Add a note about this photo...'
                : 'Ask Anbu by text or voice...'
            }
            disabled={isBusy}
            className="flex-1 min-w-0 h-10 sm:h-auto rounded-xl bg-[#132931]/90 border border-sanctuary-mist/20 px-3 sm:px-4 sm:py-2.5 text-sm text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
          />

          {/* Sound Output Toggle */}
          <button
            type="button"
            onClick={onToggleSpeakResponses}
            aria-pressed={!db.settings.speakResponses}
            title={db.settings.speakResponses ? 'Mute spoken replies' : 'Unmute spoken replies'}
            className={`inline-flex items-center justify-center rounded-xl h-10 w-10 sm:h-auto sm:w-auto sm:p-2.5 border transition cursor-pointer shrink-0 ${
              db.settings.speakResponses
                ? 'bg-black/20 hover:bg-white/12 border-sanctuary-mist/20 text-sanctuary-light'
                : 'bg-sanctuary-amber/25 border-sanctuary-amber/60 text-sanctuary-light'
            }`}
          >
            {db.settings.speakResponses ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>

          {/* Send Button */}
          <button
            type="submit"
            disabled={(!inputText.trim() && !attachedImage) || isBusy}
            aria-label="Send message"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/14 hover:bg-white/22 border border-sanctuary-mist/25 text-sanctuary-light h-10 w-10 sm:h-auto sm:w-auto sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-semibold transition disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>

          {/* Primary Start Voice / End Voice Button */}
          {!voiceConnected ? (
            <button
              type="button"
              onClick={() => {
                setAvatarPaused(false);
                onStartVoice();
              }}
              aria-label="Start live voice"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep h-10 w-10 sm:h-auto sm:w-auto sm:px-4 sm:py-2.5 text-xs sm:text-sm font-bold hover:opacity-95 transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">Start Voice</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleMicMute}
                title={micMuted ? 'Unmute live microphone' : 'Mute live microphone'}
                aria-label={micMuted ? 'Unmute live microphone' : 'Mute live microphone'}
                className={`inline-flex items-center justify-center rounded-xl h-10 w-10 sm:h-auto sm:w-auto sm:p-2.5 border transition cursor-pointer ${
                  micMuted
                    ? 'bg-sanctuary-amber/30 border-sanctuary-amber text-white'
                    : 'bg-emerald-400/20 border-emerald-300/50 text-emerald-100'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onStopVoice}
                aria-label="End live voice"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sanctuary-amber text-white h-10 w-10 sm:h-auto sm:w-auto sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-bold hover:opacity-95 transition cursor-pointer whitespace-nowrap"
              >
                <PhoneOff className="w-4 h-4" />
                <span className="hidden sm:inline">End Voice</span>
              </button>
            </div>
          )}
        </form>
      </section>
    </div>
  );
};
