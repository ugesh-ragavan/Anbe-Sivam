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
  Camera,
  ShieldCheck,
  Baby,
  Star,
  BookMarked,
  Trash2,
  Crown,
  Lock,
  Gamepad2,
  Music2,
  Headphones,
  PenLine,
  TrendingUp,
  Target,
  SlidersHorizontal,
  HeartPulse,
  Compass,
} from 'lucide-react';
import { formatIstTime, getIstHour } from '../utils/istTime';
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
import { SongPlayerCard } from '../components/SongPlayerCard';
import { LiveCameraModal } from '../components/LiveCameraModal';
import type { ActiveSongSession, AnbuSong } from '../services/anbuSongs';
import {
  ANBU_QUICK_PULSES,
  DEFAULT_CORE_PILLARS,
  USER_FEELING_PRESETS,
  getVoiceOptionsForAvatar,
  hasTamilScript,
  resolveEffectiveVoiceName,
} from '../services/anbuAgent';
import { KID_QUICK_PULSES } from '../services/kidMode';
import { getStoredSivamThemeId } from '../services/sivamThemes';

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
  activeSong?: ActiveSongSession | null;
  userFavoriteSongs?: string[];
  onStopSong?: () => void;
  onReplaySong?: () => void;
  onNextFavoriteSong?: () => void;
  onToggleFavoriteSong?: (title: string) => void;
  onPickSong?: (song: AnbuSong | { title: string; language: 'ta' | 'en' | 'tanglish' }) => void;
  onOpenYouTubeMusicPlayer?: () => void;
  onPlayFullSongOnYouTube?: (title: string) => void;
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
  onRequestExitKidMode?: () => void;
  onWipeTempPhotos?: () => void;
  hasTempPhotosInChat?: boolean;
  isPendingApproval?: boolean;
  onRedeemActivationCode?: (code: string) => Promise<{ ok: boolean; error?: string }>;
  isPro?: boolean;
  remainingMessages?: number;
  onRequireUpgrade?: (reason?: string) => void;
}

function getBestFriendGreeting(
  displayName: string,
  _convMode: ConversationLanguageMode = 'ta'
): { headline: string; subtitle: string } {
  const hour = getIstHour();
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
  selectedFeelingPreset,
  onChangeFeelingPreset,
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
  activeSong = null,
  userFavoriteSongs = [],
  onStopSong,
  onReplaySong,
  onNextFavoriteSong,
  onToggleFavoriteSong,
  onPickSong,
  onOpenYouTubeMusicPlayer,
  onPlayFullSongOnYouTube,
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
  onRequestExitKidMode,
  onWipeTempPhotos,
  hasTempPhotosInChat = false,
  isPendingApproval = false,
  onRedeemActivationCode,
  isPro = false,
  remainingMessages,
  onRequireUpgrade,
}) => {
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<ChatImageAttachment | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const mediaMenuRef = useRef<HTMLDivElement | null>(null);
  const [dictating, setDictating] = useState(false);
  const [showPendingCodeBox, setShowPendingCodeBox] = useState(false);
  const [pendingCodeInput, setPendingCodeInput] = useState('');
  const [pendingCodeBusy, setPendingCodeBusy] = useState(false);
  const [pendingCodeError, setPendingCodeError] = useState<string | null>(null);

  useEffect(() => {
    if (!mediaMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (mediaMenuRef.current && !mediaMenuRef.current.contains(e.target as Node)) {
        setMediaMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMediaMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [mediaMenuOpen]);

  const kidMode = db.settings.kidMode;
  const isKidMode = !isPendingApproval && Boolean(kidMode?.enabled);
  const kidName = (kidMode?.childName || '').trim();
  const activeConversationMode: ConversationLanguageMode =
    db.settings.conversationMode ||
    (db.settings.speechLanguage === 'en-IN' || db.settings.speechLanguage === 'en-US'
      ? 'en'
      : 'ta');
  const dictateLang: 'en-IN' | 'ta-IN' =
    activeConversationMode === 'ta' ? 'ta-IN' : 'en-IN';

  const handleCycleConversationLanguage = () => {
    const order: ConversationLanguageMode[] = ['ta', 'tanglish', 'en', 'auto'];
    const idx = order.indexOf(activeConversationMode);
    const next = order[(idx + 1) % order.length];
    onChangeConversationMode?.(next);
  };
  const [savedJournalMsgId, setSavedJournalMsgId] = useState<string | null>(null);
  const [avatarPaused, setAvatarPaused] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [stageReaction, setStageReaction] = useState<{
    text: string;
    emote: AvatarEmoteType;
    nonce: number;
  } | null>(null);
  const [hasTappedStage, setHasTappedStage] = useState(false);

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const stageReactionTimerRef = useRef<number | null>(null);
  const stageEmoteIndexRef = useRef<number>(0);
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
      if (stageReactionTimerRef.current !== null) {
        window.clearTimeout(stageReactionTimerRef.current);
      }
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

  // Auto-wipe any staged unsent photo after 3 minutes so it never lingers in browser memory
  useEffect(() => {
    if (!attachedImage) return;
    const timer = window.setTimeout(() => {
      setAttachedImage(null);
    }, 180_000);
    return () => window.clearTimeout(timer);
  }, [attachedImage]);

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isPro) {
      onRequireUpgrade?.(
        'Photo sharing ("Show Anbu") is a Pro feature. Start your 7-day free trial to share photos!'
      );
      return;
    }
    setImageError(null);
    try {
      const prepared = await prepareImageAttachment(file);
      setAttachedImage(prepared);
      onTriggerEmote?.('camera');
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Could not attach image.');
    }
  };

  const handlePasteImage = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (!file) continue;
        e.preventDefault();
        if (!isPro) {
          onRequireUpgrade?.(
            'Photo sharing ("Show Anbu") is a Pro feature. Start your 7-day free trial to share photos!'
          );
          return;
        }
        setImageError(null);
        try {
          const prepared = await prepareImageAttachment(file);
          setAttachedImage({
            ...prepared,
            fileName: prepared.fileName || 'Pasted screenshot',
          });
          onTriggerEmote?.('camera');
        } catch (err) {
          setImageError(err instanceof Error ? err.message : 'Could not paste screenshot.');
        }
        return;
      }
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
        activeSong ||
        activeLecture ||
        lecturePickerOpen ||
        showActiveSprintOnly ||
        amnesiaOverlay)
  );

  const displayName = (db.profile.name || 'Friend').trim();
  const greeting = isKidMode
    ? {
        headline: kidName ? `Hi ${kidName}!` : 'Hi little buddy!',
        subtitle:
          'Ready for rhymes, fun stories, and silly adventures with Anbu? Tap a button or just talk to me!',
      }
    : getBestFriendGreeting(displayName, activeConversationMode);
  const activeQuickPulses = isKidMode ? KID_QUICK_PULSES : ANBU_QUICK_PULSES;
  const voiceDisplayLang =
    activeConversationMode === 'ta'
      ? 'Tamil'
      : activeConversationMode === 'tanglish'
      ? 'Tanglish'
      : activeConversationMode === 'en'
      ? 'English'
      : 'Auto';

  const STAGE_REACTIONS: Array<{ emote: AvatarEmoteType; line: string }> = isKidMode
    ? [
        { emote: 'high_five', line: 'High-five!! You are awesome!' },
        { emote: 'dance', line: 'Wiggle dance time! Ready to play?' },
        { emote: 'heart', line: 'Big buddy cheer for you!' },
        { emote: 'laugh', line: 'Hehe, tell me a silly joke!' },
      ]
    : [
        { emote: 'high_five', line: 'High-five! Let’s make today count.' },
        { emote: 'cheer', line: 'Locked in and cheering for you!' },
        { emote: 'heart', line: 'Always in your corner.' },
        { emote: 'laugh', line: 'Haha, love the energy!' },
        { emote: 'thumbs_up', line: 'Looking good — what’s our next move?' },
      ];

  const handleStageAvatarInteract = () => {
    if (isPendingApproval) return;
    setAvatarPaused(false);
    setHasTappedStage(true);
    const nextIdx = stageEmoteIndexRef.current % STAGE_REACTIONS.length;
    stageEmoteIndexRef.current += 1;
    const picked = STAGE_REACTIONS[nextIdx];
    onTriggerEmote?.(picked.emote);
    setStageReaction({
      text: picked.line,
      emote: picked.emote,
      nonce: Date.now(),
    });
    if (stageReactionTimerRef.current !== null) {
      window.clearTimeout(stageReactionTimerRef.current);
    }
    stageReactionTimerRef.current = window.setTimeout(() => {
      setStageReaction(null);
    }, 2800);
  };

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = heroSectionRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    el.style.setProperty('--spot-x', `${xPct.toFixed(1)}%`);
    el.style.setProperty('--spot-y', `${yPct.toFixed(1)}%`);
  };

  const getQuickPulseIcon = (label: string) => {
    const lower = label.toLowerCase();
    if (lower.includes('youtube') || lower.includes('music')) {
      return <Play className="w-3.5 h-3.5 text-rose-300 shrink-0 fill-current" />;
    }
    if (lower.includes('sing') || lower.includes('rhyme')) {
      return <Music2 className="w-3.5 h-3.5 text-sanctuary-dew/90 shrink-0" />;
    }
    if (lower.includes('game') || lower.includes('play') || lower.includes('riddle')) {
      return <Gamepad2 className="w-3.5 h-3.5 text-sanctuary-dew/90 shrink-0" />;
    }
    if (lower.includes('feedback') || lower.includes('honest')) {
      return <Target className="w-3.5 h-3.5 text-sanctuary-dew/90 shrink-0" />;
    }
    if (lower.includes('write') || lower.includes('talk') || lower.includes('story')) {
      return <PenLine className="w-3.5 h-3.5 text-sanctuary-dew/90 shrink-0" />;
    }
    if (lower.includes('lecture')) {
      return <Headphones className="w-3.5 h-3.5 text-sanctuary-dew/90 shrink-0" />;
    }
    if (lower.includes('good') || lower.includes('progress')) {
      return <TrendingUp className="w-3.5 h-3.5 text-sanctuary-dew/90 shrink-0" />;
    }
    return <Sparkles className="w-3.5 h-3.5 text-sanctuary-dew/90 shrink-0" />;
  };

  const formatActionSummary = (act: AgenticActionNotice): { text: string; destination: NavPage } => {
    const pillarLabel = resolvePillarLabel(act.pillar);
    switch (act.kind) {
      case 'quest':
      case 'task':
        return {
          text: `Added to-do (${pillarLabel}): “${act.taskTitle}”`,
          destination: 'life',
        };
      case 'todo_completed':
        return {
          text: `Checked off to-do (${pillarLabel}): “${act.taskTitle}”`,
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
      case 'star_day':
        return {
          text: `Starred happy moment: “${act.taskTitle}”`,
          destination: 'journal',
        };
      case 'hard_lesson':
        return {
          text: `Saved hard learning to Story & Memory: “${act.taskTitle}”`,
          destination: 'journal',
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
      case 'micro_log':
        return {
          text:
            act.pillar === 'finance'
              ? `Logged to Finance: “${act.taskTitle}”`
              : `Logged to Health: “${act.taskTitle}”`,
          destination: 'life',
        };
      case 'tracker':
        return {
          text: `Daily Health Tracker: ${act.taskTitle}`,
          destination: 'life',
        };
      case 'setting':
        return {
          text: `Updated setting: ${act.taskTitle}`,
          destination: 'settings',
        };
      case 'navigation':
        return {
          text: `Opened ${act.taskTitle}`,
          destination: 'home',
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
    const isMemoryLearn = act.kind === 'memory' || act.source === 'persona' || act.source === 'memory';
    const hideViewLink = act.kind === 'navigation';
    const canUndo = true;
    const resolvedDestination = isMemoryLearn ? 'settings' : destination;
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
          {act.kind === 'star_day' ? (
            <Star
              className={`w-3.5 h-3.5 shrink-0 ${
                darkSurface ? 'text-amber-300 fill-amber-300' : 'text-amber-500 fill-amber-400'
              }`}
            />
          ) : act.kind === 'hard_lesson' ? (
            <BookMarked
              className={`w-3.5 h-3.5 shrink-0 ${
                darkSurface ? 'text-sanctuary-dew' : 'text-sanctuary-pine'
              }`}
            />
          ) : act.kind === 'setting' ? (
            <SlidersHorizontal
              className={`w-3.5 h-3.5 shrink-0 ${
                darkSurface ? 'text-sanctuary-dew' : 'text-sanctuary-pine'
              }`}
            />
          ) : act.kind === 'tracker' ? (
            <HeartPulse
              className={`w-3.5 h-3.5 shrink-0 ${
                darkSurface ? 'text-emerald-300' : 'text-emerald-700'
              }`}
            />
          ) : act.kind === 'navigation' ? (
            <Compass
              className={`w-3.5 h-3.5 shrink-0 ${
                darkSurface ? 'text-sanctuary-dew' : 'text-sanctuary-pine'
              }`}
            />
          ) : (
            <Sparkles
              className={`w-3.5 h-3.5 shrink-0 ${
                darkSurface ? 'text-sanctuary-dew' : 'text-sanctuary-pine'
              }`}
            />
          )}
          <span className="truncate">{text}</span>
        </span>
        {!act.undone ? (
          <span className="inline-flex items-center gap-2.5 shrink-0">
            {!hideViewLink && (
              <button
                type="button"
                onClick={() => {
                  if (isMemoryLearn) {
                    try {
                      window.sessionStorage.setItem('anbu_scroll_to_knows', '1');
                    } catch {
                      // ignore storage restriction
                    }
                  }
                  onNavigate(resolvedDestination);
                }}
                className={`inline-flex items-center gap-0.5 font-semibold hover:underline cursor-pointer ${
                  darkSurface ? 'text-sanctuary-light' : 'text-sanctuary-pine'
                }`}
              >
                <span>{isMemoryLearn ? 'Edit' : 'View'}</span>
                {!isMemoryLearn && <ArrowUpRight className="w-3 h-3" />}
              </button>
            )}
            {canUndo && (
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
            )}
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
      {/* Prominent On-Screen Camera Active Safety Indicator */}
      {cameraActive && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 rounded-full bg-[#7A1E1E] border border-red-300/60 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xl"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-red-400 animate-pulse" aria-hidden="true" />
          <span>Camera Active · Private Temp View (Never Saved)</span>
        </div>
      )}

      {/* ── 1. FULL-HEIGHT HERO SANCTUARY STAGE ── */}
      <section
        ref={heroSectionRef}
        onPointerMove={handleHeroPointerMove}
        className="flex-1 min-h-0 sivam-hero-shell rounded-2xl sm:rounded-3xl border border-sanctuary-mist/20 relative overflow-hidden flex flex-col"
      >
        {/* Subtle Interactive Studio Spotlight & Concentric Sanctuary Depth */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 sivam-stage-spotlight"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <div
            className={`w-[320px] h-[320px] sm:w-[460px] sm:h-[460px] rounded-full blur-3xl transition-colors duration-500 ${
              assistantState === 'speaking'
                ? 'bg-sanctuary-dew/14'
                : assistantState === 'listening'
                ? 'bg-emerald-300/12'
                : assistantState === 'thinking'
                ? 'bg-amber-200/12'
                : 'bg-sanctuary-mist/8'
            }`}
          />
          <div className="absolute w-[340px] h-[340px] sm:w-[500px] sm:h-[500px] rounded-full border border-sanctuary-mist/[0.07]" />
          <div className="hidden sm:block absolute w-[680px] h-[680px] rounded-full border border-sanctuary-dew/[0.04]" />
        </div>

        {/* Top Greeting & Minimal Control Row */}
        <header
          className={`px-3.5 sm:px-7 pb-1 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-3 z-10 shrink-0 ${
            hasStageOverlay ? 'pt-2.5 sm:pt-6' : 'pt-3.5 sm:pt-6'
          }`}
        >
          <div className="flex items-start justify-between gap-2 sm:block min-w-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className={`font-extrabold tracking-tight text-sanctuary-light leading-tight ${
                    hasStageOverlay ? 'text-base sm:text-3xl' : 'text-xl sm:text-3xl'
                  }`}
                >
                  {greeting.headline}
                </h1>
                {isKidMode && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300/20 border border-amber-200/45 px-2.5 py-0.5 text-[11px] font-bold text-amber-100">
                    <Baby className="w-3.5 h-3.5 text-amber-200" />
                    <span>Kid Mode Active</span>
                    {onRequestExitKidMode && (
                      <button
                        type="button"
                        onClick={onRequestExitKidMode}
                        className="ml-1 rounded-full bg-black/25 hover:bg-black/40 px-1.5 py-0.5 text-[10px] font-semibold text-amber-100 transition cursor-pointer"
                      >
                        Exit
                      </button>
                    )}
                  </span>
                )}
              </div>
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
              {(assistantState === 'speaking' || isBusy || activeSong?.status === 'playing') && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeSong?.status === 'playing') onStopSong?.();
                    onInterrupt();
                  }}
                  title="Stop current response"
                  className="inline-flex items-center gap-1 rounded-xl bg-sanctuary-amber/25 hover:bg-sanctuary-amber/40 border border-sanctuary-amber/55 px-2 py-1.5 text-[11px] font-semibold text-sanctuary-light transition cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile-only compact Voice + Vibe + Language bar (frees up bottom composer bar on mobile) */}
          <div className="flex sm:hidden items-center gap-1.5 flex-wrap">
            <div className="inline-flex items-center gap-1 rounded-xl bg-black/20 border border-sanctuary-mist/20 px-2.5 py-1 text-[11px] text-sanctuary-mist/90">
              <label htmlFor="anbu-mobile-voice-select" className="text-[11px] text-sanctuary-mist/75">
                Voice:
              </label>
              <select
                id="anbu-mobile-voice-select"
                aria-label="Change Anbu voice"
                value={resolveEffectiveVoiceName(db.settings.voiceName, db.settings.avatarStyle)}
                onChange={(e) => onChangeVoice?.(e.target.value)}
                className="bg-transparent font-semibold text-sanctuary-light text-[11px] focus:outline-none cursor-pointer pr-0.5"
              >
                {getVoiceOptionsForAvatar(db.settings.avatarStyle).map((v) => (
                  <option key={v.id} value={v.id} className="bg-[#1C3B47] text-sanctuary-light">
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            {!isKidMode && onChangeFeelingPreset && (
              <div className="inline-flex items-center gap-1 rounded-xl bg-black/20 border border-sanctuary-mist/20 px-2.5 py-1 text-[11px] text-sanctuary-mist/90">
                <label htmlFor="anbu-mobile-vibe-select" className="text-[11px] text-sanctuary-mist/75">
                  Vibe:
                </label>
                <select
                  id="anbu-mobile-vibe-select"
                  aria-label="Tune Anbu mood vibe"
                  value={selectedFeelingPreset}
                  onChange={(e) => {
                    const next = e.target.value as UserFeelingPreset;
                    onChangeFeelingPreset(next);
                    onTriggerEmote?.(
                      next === 'fired_up'
                        ? 'cheer'
                        : next === 'heavy' || next === 'tired'
                        ? 'heart'
                        : next === 'overthinking'
                        ? 'thinking'
                        : 'thumbs_up'
                    );
                  }}
                  className="bg-transparent font-semibold text-sanctuary-dew text-[11px] focus:outline-none cursor-pointer pr-0.5"
                >
                  {USER_FEELING_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id} className="bg-[#1C3B47] text-sanctuary-light">
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!isKidMode && !isPendingApproval && onOpenYouTubeMusicPlayer && (
              <button
                type="button"
                onClick={onOpenYouTubeMusicPlayer}
                title="Open YouTube Music floating player (full songs)"
                aria-label="Open YouTube Music floating player"
                className="inline-flex items-center gap-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 px-2 py-1 text-[11px] font-semibold text-rose-200 transition cursor-pointer"
              >
                <Music2 className="w-3 h-3" />
                <span>Music</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCycleConversationLanguage}
              title="Switch Anbu conversation & voice language (Auto / English / Tamil / Tanglish)"
              className="inline-flex items-center rounded-xl bg-black/20 hover:bg-white/12 border border-sanctuary-mist/20 px-2.5 py-1 text-[11px] font-semibold text-sanctuary-dew transition cursor-pointer whitespace-nowrap"
            >
              {activeConversationMode === 'ta'
                ? 'Tamil'
                : activeConversationMode === 'tanglish'
                ? 'Tanglish'
                : activeConversationMode === 'en'
                ? 'EN'
                : 'Auto'}
            </button>
          </div>

          {/* Desktop / Tablet controls */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            {!isKidMode && !isPendingApproval && onOpenYouTubeMusicPlayer && (
              <button
                type="button"
                onClick={onOpenYouTubeMusicPlayer}
                title="Open snappy YouTube Music floating player (full songs)"
                aria-label="Open YouTube Music floating player"
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 px-2.5 py-1 text-xs font-semibold text-rose-100 transition cursor-pointer"
              >
                <Music2 className="w-3.5 h-3.5 text-rose-300" />
                <span>Music</span>
              </button>
            )}
            {!isKidMode && onChangeFeelingPreset && (
              <div className="flex items-center gap-1.5 rounded-xl bg-black/20 hover:bg-black/30 border border-sanctuary-mist/20 px-2.5 py-1 text-xs text-sanctuary-mist/90 transition">
                <label htmlFor="anbu-quick-vibe-select" className="text-[11px] text-sanctuary-mist/75">
                  Vibe:
                </label>
                <select
                  id="anbu-quick-vibe-select"
                  aria-label="Tune Anbu mood vibe"
                  value={selectedFeelingPreset}
                  onChange={(e) => {
                    const next = e.target.value as UserFeelingPreset;
                    onChangeFeelingPreset(next);
                    onTriggerEmote?.(
                      next === 'fired_up'
                        ? 'cheer'
                        : next === 'heavy' || next === 'tired'
                        ? 'heart'
                        : next === 'overthinking'
                        ? 'thinking'
                        : 'thumbs_up'
                    );
                  }}
                  className="bg-transparent font-semibold text-sanctuary-dew text-xs focus:outline-none cursor-pointer pr-0.5"
                >
                  {USER_FEELING_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id} className="bg-[#1C3B47] text-sanctuary-light">
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-1.5 rounded-xl bg-black/20 hover:bg-black/30 border border-sanctuary-mist/20 px-2.5 py-1 text-xs text-sanctuary-mist/90 transition">
              <label htmlFor="anbu-quick-voice-select" className="text-[11px] text-sanctuary-mist/75">
                Voice:
              </label>
              <select
                id="anbu-quick-voice-select"
                aria-label="Change Anbu voice"
                value={resolveEffectiveVoiceName(db.settings.voiceName, db.settings.avatarStyle)}
                onChange={(e) => onChangeVoice?.(e.target.value)}
                className="bg-transparent font-semibold text-sanctuary-light text-xs focus:outline-none cursor-pointer pr-1"
              >
                {getVoiceOptionsForAvatar(db.settings.avatarStyle).map((v) => (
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

            {(assistantState === 'speaking' || isBusy || activeSong?.status === 'playing') && (
              <button
                type="button"
                onClick={() => {
                  if (activeSong?.status === 'playing') onStopSong?.();
                  onInterrupt();
                }}
                title="Stop current response"
                className="inline-flex items-center gap-1 rounded-xl bg-sanctuary-amber/25 hover:bg-sanctuary-amber/40 border border-sanctuary-amber/55 px-2.5 py-1.5 text-xs font-semibold text-sanctuary-light transition cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            )}
          </div>
        </header>

        {/* Activation Pending Banner (ANBU00 Request-Access Portal Preview) */}
        {isPendingApproval && !chatDrawerOpen && (
          <div className="px-3 sm:px-7 pt-2 z-10 shrink-0">
            <div className="max-w-2xl rounded-2xl bg-[#2A2210]/92 backdrop-blur-md border border-amber-300/45 px-3.5 py-2.5 shadow-lg space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="mt-0.5 h-6 w-6 rounded-lg bg-amber-300/20 text-amber-200 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
                      Activation Pending · Admin Approval Requested (ANBU00)
                    </p>
                    <p className="text-xs text-amber-50/95 leading-snug mt-0.5">
                      You can explore the portal while waiting for admin approval. Anbu conversation unlocks automatically once approved.
                    </p>
                  </div>
                </div>
                {onRedeemActivationCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPendingCodeBox((prev) => !prev);
                      setPendingCodeError(null);
                    }}
                    className="rounded-xl bg-amber-300/20 hover:bg-amber-300/30 border border-amber-200/40 text-amber-100 px-3 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0"
                  >
                    {showPendingCodeBox ? 'Hide code' : 'Enter instant code'}
                  </button>
                )}
              </div>

              {showPendingCodeBox && onRedeemActivationCode && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const cleaned = pendingCodeInput.trim().toUpperCase();
                    if (cleaned.length < 4) {
                      setPendingCodeError('Enter a valid 6-digit activation code.');
                      return;
                    }
                    setPendingCodeBusy(true);
                    setPendingCodeError(null);
                    try {
                      const res = await onRedeemActivationCode(cleaned);
                      if (!res.ok) {
                        setPendingCodeError(res.error || 'Could not redeem that code.');
                      } else {
                        setPendingCodeInput('');
                        setShowPendingCodeBox(false);
                      }
                    } finally {
                      setPendingCodeBusy(false);
                    }
                  }}
                  className="flex flex-wrap items-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={pendingCodeInput}
                    onChange={(e) => setPendingCodeInput(e.target.value.toUpperCase())}
                    placeholder="Enter 6-digit code"
                    maxLength={32}
                    className="flex-1 min-w-[140px] rounded-xl bg-black/30 border border-amber-200/35 px-3 py-1.5 text-xs font-mono uppercase tracking-widest text-amber-50 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-amber-100/50 focus:outline-none focus:border-amber-200"
                  />
                  <button
                    type="submit"
                    disabled={pendingCodeBusy}
                    className="rounded-xl bg-amber-300 hover:bg-amber-200 text-slate-950 px-3.5 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                  >
                    {pendingCodeBusy ? 'Checking...' : 'Activate Now'}
                  </button>
                  {pendingCodeError && (
                    <p className="w-full text-[11px] text-rose-200">{pendingCodeError}</p>
                  )}
                </form>
              )}
            </div>
          </div>
        )}

        {/* Proactive Pattern & Overload Intelligence Banner (paused automatically during Kid Mode or Pending Approval) */}
        {!isPendingApproval && !isKidMode && proactiveNudge && !voiceConnected && !chatDrawerOpen && !hasStageOverlay && (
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

        {/* Live & Recent Action Confirmation Pills (with Undo) floating cleanly on stage */}
        {!chatDrawerOpen && liveBackgroundActions.length > 0 && (
          <div className="px-3 sm:px-7 pt-1.5 z-10 shrink-0">
            <div className="max-w-xl space-y-1.5">
              {liveBackgroundActions.slice(0, 2).map((act, idx) =>
                renderSingleActionPill(act, 'live-stage', true, idx)
              )}
            </div>
          </div>
        )}

        {/* Dominant Centered Floating 2D / Rive Avatar Canvas */}
        <div
          className={`relative z-10 flex flex-col items-center justify-center px-2.5 sm:px-4 min-h-0 overflow-hidden ${
            hasStageOverlay
              ? 'flex-1 min-h-[108px] sm:min-h-[170px] pt-0.5 pb-0.5'
              : 'flex-1 pb-1 sm:pb-2'
          }`}
        >
          {/* Floating Interactive Reaction / Whisper Caption */}
          {!hasStageOverlay && !chatDrawerOpen && stageReaction && (
            <div
              key={stageReaction.nonce}
              className="sivam-stage-pop mb-1 sm:mb-1.5 max-w-xs sm:max-w-sm rounded-2xl bg-[#11262E]/82 backdrop-blur-md border border-sanctuary-dew/35 px-3.5 py-1.5 text-xs font-medium text-sanctuary-dew shadow-lg text-center"
            >
              “{stageReaction.text}”
            </div>
          )}

          {/* Tap-to-React Avatar Stage */}
          <div
            role={!hasStageOverlay && !isPendingApproval ? 'button' : undefined}
            tabIndex={!hasStageOverlay && !isPendingApproval ? 0 : undefined}
            aria-label={!hasStageOverlay && !isPendingApproval ? 'Tap Anbu for a quick reaction' : undefined}
            onClick={() => {
              if (!hasStageOverlay && !isPendingApproval) {
                handleStageAvatarInteract();
              }
            }}
            onKeyDown={(e) => {
              if (!hasStageOverlay && !isPendingApproval && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                handleStageAvatarInteract();
              }
            }}
            className={`group relative flex-1 min-h-0 w-full flex flex-col items-center justify-center ${
              !hasStageOverlay && !isPendingApproval
                ? 'cursor-pointer select-none focus:outline-none'
                : ''
            }`}
          >
            <div
              className={`w-full h-full min-h-0 flex items-center justify-center ${
                !hasStageOverlay && !isPendingApproval
                  ? 'transition-transform duration-150 ease-out group-hover:scale-[1.015] group-active:scale-[0.97]'
                  : ''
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
                uiTheme={db.settings.uiTheme || getStoredSivamThemeId()}
                size={hasStageOverlay ? 210 : 350}
                responsive
              />
            </div>

            {!hasStageOverlay && !isPendingApproval && !stageReaction && !hasTappedStage && (
              <span className="mt-0.5 text-[11px] font-medium text-sanctuary-mist/60 group-hover:text-sanctuary-dew/90 transition-colors">
                Tap Anbu to say hey
              </span>
            )}
          </div>
        </div>

        {/* Anbu Blank-Slate "Memory Loss Patient" Awakening Stage Bubble */}
        {!chatDrawerOpen && amnesiaOverlay && (
          <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:pl-20 sm:pr-20 sm:pb-4 w-full flex justify-center">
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
            <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:pl-20 sm:pr-20 sm:pb-4 w-full flex justify-center">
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

        {/* Flex-Docked Stage Overlays: Singing / Lecture Mode / Active Focus Sprint (never clipped on mobile) */}
        {!chatDrawerOpen && (
          <>
            {activeSong && onStopSong && onReplaySong && onNextFavoriteSong && onToggleFavoriteSong && onPickSong ? (
              <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:pl-20 sm:pr-20 sm:pb-4 w-full flex justify-center">
                <SongPlayerCard
                  session={activeSong}
                  userFavoriteSongs={userFavoriteSongs}
                  onStop={onStopSong}
                  onReplay={onReplaySong}
                  onNextFav={onNextFavoriteSong}
                  onToggleUserFavorite={onToggleFavoriteSong}
                  onPickSong={onPickSong}
                  onPlayFullSongOnYouTube={onPlayFullSongOnYouTube}
                />
              </div>
            ) : activeLecture && onToggleLecturePause && onSelectLectureChapter && onStopLecture ? (
              <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:pl-20 sm:pr-20 sm:pb-4 w-full flex justify-center">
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
              <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:pl-20 sm:pr-20 sm:pb-4 w-full flex justify-center">
                <LectureTopicPicker
                  suggestedTopics={suggestedLectureTopics}
                  onStartLecture={(topic, count) => onStartLecture(topic, count)}
                  onClose={onCloseLecturePicker}
                />
              </div>
            ) : showActiveSprintOnly && activeFocusSprint && onCompleteFocusSprint ? (
              <div className="shrink-0 z-20 px-2.5 pb-2.5 sm:pl-20 sm:pr-20 sm:pb-4 w-full flex justify-center">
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

        {/* Bottom-Right Floating Action Cluster: Translucent Pause + Conversation Stream Toggle */}
        <div
          className={`absolute z-30 flex items-center gap-2 ${
            hasStageOverlay && !chatDrawerOpen
              ? 'top-[42px] right-3 sm:top-auto sm:bottom-5 sm:right-5'
              : 'bottom-4 right-4 sm:bottom-5 sm:right-5'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              if (assistantState === 'speaking' || isBusy) {
                onInterrupt();
              }
              setAvatarPaused((p) => !p);
            }}
            aria-pressed={avatarPaused}
            aria-label={avatarPaused ? 'Resume avatar motion' : 'Pause avatar motion'}
            title={avatarPaused ? 'Resume avatar motion' : 'Pause avatar motion'}
            className={`rounded-full border backdrop-blur-md shadow-lg flex items-center justify-center transition cursor-pointer ${
              avatarPaused
                ? 'bg-sanctuary-dew/75 hover:bg-sanctuary-dew/90 text-sanctuary-deep border-sanctuary-dew/80'
                : 'bg-[#132931]/40 hover:bg-[#1A3944]/65 border-sanctuary-mist/25 text-sanctuary-light/90'
            } ${
              hasStageOverlay && !chatDrawerOpen
                ? 'h-8 w-8 sm:h-9 sm:w-9'
                : 'h-9 w-9'
            }`}
          >
            {avatarPaused ? (
              <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setChatDrawerOpen((open) => !open)}
            aria-expanded={chatDrawerOpen}
            aria-label={chatDrawerOpen ? 'Close conversation panel' : 'Open conversation panel'}
            title={chatDrawerOpen ? 'Close conversation' : 'Open conversation stream'}
            className={`relative rounded-full bg-[#132931] hover:bg-[#1A3944] border border-sanctuary-mist/25 text-sanctuary-light shadow-xl flex items-center justify-center transition cursor-pointer ${
              hasStageOverlay && !chatDrawerOpen
                ? 'h-9 w-9 sm:h-12 sm:w-12'
                : 'h-12 w-12'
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
        </div>

        {/* Slide-Over Frosted Conversation Drawer inside the Hero Stage */}
        {chatDrawerOpen && (
          <div
            role="dialog"
            aria-label="Conversation stream"
            className="sivam-drawer-in absolute inset-y-3 right-3 z-30 w-[calc(100%-1.5rem)] sm:w-[420px] md:w-[450px] rounded-2xl bg-sanctuary-paper/97 backdrop-blur-md text-sanctuary-ink border border-sanctuary-border shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="px-4 py-3 bg-white/85 border-b border-sanctuary-border flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-sm font-bold text-sanctuary-ink">
                  {isKidMode
                    ? kidName
                      ? `Playtime with Anbu & ${kidName}`
                      : 'Playtime with Anbu'
                    : 'Chat with Anbu'}
                </p>
                <p className="text-[11px] text-sanctuary-muted truncate">
                  {isKidMode
                    ? 'Kid-safe companion · Rhymes, stories & gentle fun'
                    : 'Agentic AI best friend · English, Tamil & Tanglish'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {hasTempPhotosInChat && onWipeTempPhotos && (
                  <button
                    type="button"
                    onClick={onWipeTempPhotos}
                    title="Immediately wipe temporary photos from memory"
                    className="inline-flex items-center gap-1 rounded-lg bg-sanctuary-paper border border-sanctuary-border px-2 py-1 text-[11px] font-semibold text-sanctuary-pine hover:text-sanctuary-deep transition cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Wipe photo</span>
                  </button>
                )}
                {!isKidMode && (
                  <button
                    type="button"
                    onClick={onOpenCrisisHelp}
                    className="text-[11px] font-semibold text-crisis-red hover:underline cursor-pointer"
                  >
                    Crisis help
                  </button>
                )}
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
                          {formatIstTime(entry.timestamp)}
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
              {isKidMode ? (
                <>
                  <Baby className="w-3 h-3 text-sanctuary-pine shrink-0" />
                  <span>Kid-safe mode active · Adult nudges &amp; disclaimers are hidden.</span>
                </>
              ) : (
                <>
                  <Info className="w-3 h-3 text-sanctuary-pine shrink-0" />
                  <span>To-dos, starred moments, hard learnings &amp; memories sync automatically — always undoable.</span>
                </>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ── 2. 2-ROW BOTTOM COMMAND DOCK (Quick Pulses + Show Anbu + Voice) ── */}
      <section className="shrink-0 sivam-command-bar rounded-2xl border border-sanctuary-mist/20 px-2.5 py-2 space-y-2 sm:px-4 sm:py-3 sm:space-y-2.5">
        {/* Attached Photo Preview Strip ("Show Anbu" Ephemeral Vision) */}
        {(attachedImage || imageError) && (
          <div className="flex items-start justify-between gap-2.5 rounded-xl bg-[#132931]/90 border border-sanctuary-dew/30 px-3 py-2">
            {attachedImage ? (
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <img
                  src={attachedImage.previewDataUrl}
                  alt="Attached preview"
                  className="h-12 w-12 rounded-lg object-cover border border-sanctuary-mist/25 shrink-0 mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <p className="text-xs font-semibold text-sanctuary-light truncate">
                      Show Anbu · {attachedImage.fileName || 'Photo ready'}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-200/95">
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span>Temp memory only · Auto-wipes in 3m · Never saved</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        setInputText(
                          'Read this notebook/whiteboard, extract every task into My Life, and summarize the notes in Story!'
                        )
                      }
                      className="rounded-lg bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2 py-0.5 text-[11px] font-medium text-sanctuary-dew transition cursor-pointer"
                    >
                      Notebook → Tasks &amp; Story
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setInputText(
                          'Give me an honest X/10 score on this vibe/outfit/meal/desk and one specific tip to level it up!'
                        )
                      }
                      className="rounded-lg bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2 py-0.5 text-[11px] font-medium text-sanctuary-dew transition cursor-pointer"
                    >
                      Rate Vibe / Outfit (X/10)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setInputText('Help me decide or draft the best reply for this screenshot!')
                      }
                      className="rounded-lg bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2 py-0.5 text-[11px] font-medium text-sanctuary-dew transition cursor-pointer"
                    >
                      Help me reply / decide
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
              title="Wipe photo from memory now"
              aria-label="Wipe attached photo now"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-sanctuary-mist/85 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Wipe now</span>
            </button>
          </div>
        )}

        {/* Subtle Remaining Free Messages Counter when <= 5 left */}
        {!isPro && typeof remainingMessages === 'number' && remainingMessages >= 0 && remainingMessages <= 5 && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/12 border border-amber-300/30 px-3 py-1.5 text-[11px] text-amber-100">
            <span className="font-medium">
              {remainingMessages === 0
                ? 'Daily free limit reached (0 of 10 conversations left today).'
                : `${remainingMessages} free ${remainingMessages === 1 ? 'conversation' : 'conversations'} left today (text or Start Voice).`}
            </span>
            <button
              type="button"
              onClick={() =>
                onRequireUpgrade?.(
                  remainingMessages === 0
                    ? 'You have used all 10 free conversations today. Start your 7-day free Pro trial for unlimited chats & Live Voice!'
                    : 'Upgrade to Pro with a 7-day free trial for unlimited daily chats & Live Voice with Anbu!'
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 px-2 py-0.5 font-bold text-amber-100 transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Crown className="w-3 h-3 text-amber-300" />
              <span>Unlock Unlimited</span>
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
            className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5"
          >
            {activeQuickPulses.map((pulse) => (
              <button
                key={pulse.label}
                type="button"
                disabled={isBusy}
                title={'hint' in pulse ? pulse.hint : pulse.label}
                onClick={() => {
                  setAvatarPaused(false);
                  onSendMessage(pulse.label);
                }}
                className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap rounded-xl bg-black/20 hover:bg-white/14 hover:-translate-y-0.5 hover:border-sanctuary-dew/45 active:scale-[0.98] border border-sanctuary-mist/20 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-medium text-sanctuary-light transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:hover:translate-y-0"
              >
                {getQuickPulseIcon(pulse.label)}
                <span>{pulse.label}</span>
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

        {/* Row 2: Unified Message, Live Camera, Photo ("Show Anbu") & Voice Input Bar */}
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
            title="Switch Anbu conversation & voice language (Auto / English / Tamil / Tanglish)"
            className="hidden sm:inline-flex items-center justify-center rounded-xl bg-black/20 hover:bg-white/12 border border-sanctuary-mist/20 px-3 py-2.5 text-xs font-semibold text-sanctuary-dew transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            {activeConversationMode === 'ta'
              ? 'Tamil'
              : activeConversationMode === 'tanglish'
              ? 'Tanglish'
              : activeConversationMode === 'en'
              ? 'EN'
              : 'Auto'}
          </button>

          {/* Unified "Show Anbu" Camera & Add Photo Button (visible on both laptop & mobile) */}
          <div ref={mediaMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!isPro) {
                  onRequireUpgrade?.(
                    'Camera & photo sharing ("Show Anbu") is a Pro feature. Start your 7-day free trial!'
                  );
                  return;
                }
                setMediaMenuOpen((open) => !open);
              }}
              disabled={isBusy}
              aria-expanded={mediaMenuOpen}
              aria-haspopup="menu"
              aria-label="Show Anbu — Camera or Add Photo"
              title={
                isPro
                  ? 'Show Anbu — Snap live camera or upload photo/screenshot (temp memory only)'
                  : 'Show Anbu — Pro feature (7-day free trial)'
              }
              className={`relative inline-flex items-center justify-center rounded-xl h-10 w-10 border transition cursor-pointer shrink-0 disabled:opacity-45 ${
                cameraModalOpen || cameraActive
                  ? 'bg-red-500/25 border-red-300/70 text-red-100'
                  : attachedImage || mediaMenuOpen
                  ? 'bg-sanctuary-dew/20 border-sanctuary-dew text-sanctuary-dew'
                  : 'bg-black/20 hover:bg-white/12 text-sanctuary-light border-sanctuary-mist/20'
              }`}
            >
              <Camera className="w-4 h-4" />
              {!isPro && (
                <Lock className="w-2.5 h-2.5 text-amber-300 absolute top-1 right-1" />
              )}
            </button>

            {mediaMenuOpen && (
              <div
                role="menu"
                aria-label="Show Anbu media options"
                className="sivam-stage-pop absolute bottom-full left-0 mb-2 z-40 w-52 rounded-xl bg-[#132931]/98 backdrop-blur-md border border-sanctuary-mist/25 shadow-2xl p-1.5 space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMediaMenuOpen(false);
                    setImageError(null);
                    setCameraModalOpen(true);
                    onTriggerEmote?.('camera');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-sanctuary-light hover:bg-white/12 transition cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-sanctuary-dew shrink-0" />
                  <span>Live Camera Snap</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMediaMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-sanctuary-light hover:bg-white/12 transition cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-sanctuary-dew shrink-0" />
                  <span>Add Photo / Screenshot</span>
                </button>
              </div>
            )}
          </div>

          {/* Speech-to-Text Dictation Button (Desktop bar — hidden on mobile to keep input wide & uncluttered) */}
          <button
            type="button"
            onClick={toggleWebSpeechDictation}
            disabled={isBusy}
            aria-label={dictating ? 'Stop voice dictation' : 'Dictate message with microphone'}
            title={dictating ? 'Stop dictation' : `Speak to type (${voiceDisplayLang})`}
            className={`hidden sm:inline-flex items-center justify-center rounded-xl h-10 w-10 border transition cursor-pointer shrink-0 disabled:opacity-45 ${
              dictating
                ? 'bg-sanctuary-amber text-white border-sanctuary-amber animate-pulse'
                : 'bg-black/20 hover:bg-white/12 text-sanctuary-light border-sanctuary-mist/20'
            }`}
          >
            {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Clean Full-Width Text Input (supports direct Ctrl+V / Cmd+V screenshot paste!) */}
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onPaste={(e) => {
              void handlePasteImage(e);
            }}
            placeholder={
              dictating
                ? `Listening (${voiceDisplayLang})... speak now`
                : attachedImage
                ? 'Ask Anbu to score, extract tasks, or draft a reply...'
                : isKidMode
                ? kidName
                  ? `Say hi to Anbu, ${kidName}! Ask for a rhyme or story...`
                  : 'Ask Anbu for a rhyme, story, or silly joke...'
                : 'Ask Anbu by text, voice, or paste a screenshot...'
            }
            disabled={isBusy}
            className="flex-1 min-w-0 h-10 sm:h-auto rounded-xl bg-[#132931]/90 border border-sanctuary-mist/20 px-3 sm:px-4 sm:py-2.5 text-sm text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
          />

          {/* Send Button (placed before Mute button) */}
          <button
            type="submit"
            disabled={(!inputText.trim() && !attachedImage) || isBusy}
            aria-label="Send message"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/14 hover:bg-white/22 border border-sanctuary-mist/25 text-sanctuary-light h-10 w-10 sm:h-auto sm:w-auto sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-semibold transition disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>

          {/* Sound Output Mute / Unmute Toggle (switched after Send button) */}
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

          {/* Primary Start Voice / End Voice Button */}
          {!voiceConnected ? (
            <button
              type="button"
              onClick={() => {
                if (!isPro && typeof remainingMessages === 'number' && remainingMessages <= 0) {
                  onRequireUpgrade?.(
                    'You have used all 10 free conversations today. Start your 7-day free Pro trial for unlimited chats & Live Voice!'
                  );
                  return;
                }
                setAvatarPaused(false);
                onStartVoice();
              }}
              aria-label="Start live voice"
              title={
                isPro
                  ? 'Start Live Streaming Voice with Anbu'
                  : typeof remainingMessages === 'number'
                  ? `Start Live Voice with Anbu (${remainingMessages} free conversation${remainingMessages === 1 ? '' : 's'} left today)`
                  : 'Start Live Voice with Anbu (10 free conversations/day)'
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep h-10 w-10 sm:h-auto sm:w-auto sm:px-4 sm:py-2.5 text-xs sm:text-sm font-bold shadow-md hover:shadow-lg hover:-translate-y-px active:scale-[0.98] hover:opacity-95 transition-all duration-150 cursor-pointer shrink-0 whitespace-nowrap"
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

      {/* Live Camera Snap Modal ("Show Anbu" Ephemeral Vision) */}
      <LiveCameraModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={(attachment) => {
          setAttachedImage(attachment);
          setCameraModalOpen(false);
          onTriggerEmote?.('camera');
        }}
        onCameraActiveChange={setCameraActive}
      />
    </div>
  );
};
