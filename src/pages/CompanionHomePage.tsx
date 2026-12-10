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
} from 'lucide-react';
import type {
  AssistantState,
  AvatarEmotion,
  CompanionMode,
  CopingExercise,
  MoodCheckIn,
  NavPage,
  SivamDatabase,
  SivamMoodMode,
  TranscriptEntry,
  UserFeelingPreset,
} from '../types';
import { findExerciseByIdOrQuery } from '../data/exercises';
import { HerbaAvatar } from '../components/HerbaAvatar';
import { resolveAvatarAnimationState } from '../components/SivamRiveAvatar';
import { NextStepCard } from '../components/NextStepCard';
import { ANBU_QUICK_PULSES, hasTamilScript } from '../services/anbuAgent';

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
  selectedMoodMode: SivamMoodMode;
  onChangeMoodMode: (mood: SivamMoodMode) => void;
  selectedFeelingPreset: UserFeelingPreset;
  onChangeFeelingPreset: (preset: UserFeelingPreset) => void;
  lipSyncNonce: number;
  onTriggerLipSync: () => void;
  audioLevelRef: React.MutableRefObject<number>;
  voiceConnected: boolean;
  micMuted: boolean;
  isBusy: boolean;
  liveDraftText?: string;
  transcript: TranscriptEntry[];
  onStartVoice: () => void;
  onStopVoice: () => void;
  onToggleMicMute: () => void;
  onToggleSpeakResponses: () => void;
  onInterrupt: () => void;
  onSendMessage: (text: string, forcedMood?: SivamMoodMode) => void;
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

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const CompanionHomePage: React.FC<CompanionHomePageProps> = ({
  db,
  assistantState,
  statusDetail,
  avatarEmotion,
  selectedMoodMode,
  onChangeMoodMode,
  lipSyncNonce,
  audioLevelRef,
  voiceConnected,
  micMuted,
  isBusy,
  liveDraftText = '',
  transcript,
  onStartVoice,
  onStopVoice,
  onToggleMicMute,
  onToggleSpeakResponses,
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
  const [dictating, setDictating] = useState(false);
  const [dictateLang, setDictateLang] = useState<'en-IN' | 'ta-IN'>(
    db.settings.speechLanguage === 'ta-IN' ? 'ta-IN' : 'en-IN'
  );
  const [savedJournalMsgId, setSavedJournalMsgId] = useState<string | null>(null);
  const [avatarPaused, setAvatarPaused] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [dismissedPreviewId, setDismissedPreviewId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const quickPulseRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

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
    if (!cleaned || isBusy) return;
    if (dictating && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setDictating(false);
    }
    setInputText('');
    setAvatarPaused(false);
    setDismissedPreviewId(null);
    onSendMessage(cleaned);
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

  // Only show floating reply whisper on hero stage after user has interacted in this session
  const hasUserSpoken = transcript.some((m) => m.role === 'user');
  const latestAssistantMsg = [...transcript].reverse().find((m) => m.role === 'assistant') || null;
  const showFloatingWhisper =
    !chatDrawerOpen &&
    (Boolean(liveDraftText) ||
      isBusy ||
      (hasUserSpoken &&
        latestAssistantMsg &&
        dismissedPreviewId !== latestAssistantMsg.id));

  const greeting = getTimeOfDayGreeting();
  const displayName = (db.profile.name || 'Friend').trim();
  const voiceDisplayLang = dictateLang === 'ta-IN' ? 'தமிழ்' : 'English';

  const renderAgenticBadge = (entry: TranscriptEntry, darkSurface: boolean) => {
    if (!entry.agenticAction) return null;
    const act = entry.agenticAction;
    const summaryText =
      act.kind === 'pillar'
        ? `Saved to ${act.pillar || 'Life'} Pillar: “${act.taskTitle}”`
        : act.kind === 'journal'
        ? `Saved to Journal & Story: “${act.taskTitle}”`
        : act.kind === 'mood'
        ? `Logged mood insight: ${act.taskTitle}`
        : `Added to Rhythm & Tasks: “${act.taskTitle}”`;

    return (
      <div
        className={`mt-2.5 pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
          darkSurface ? 'border-sanctuary-mist/20' : 'border-sanctuary-border/80'
        }`}
      >
        <span
          className={`inline-flex items-center gap-1.5 ${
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
          <span>{summaryText}</span>
        </span>
        {!act.undone ? (
          <span className="inline-flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(act.targetPage || 'rhythm')}
              className={`inline-flex items-center gap-0.5 font-semibold hover:underline cursor-pointer ${
                darkSurface ? 'text-sanctuary-light' : 'text-sanctuary-pine'
              }`}
            >
              <span>View</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onUndoAgenticTask(act.taskId, entry.id)}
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

  return (
    <div className="h-full min-h-0 flex flex-col gap-2.5 sm:gap-3 p-2.5 md:p-0 overflow-hidden">
      {/* ── 1. FULL-HEIGHT HERBARAJ-INSPIRED HERO SANCTUARY STAGE ── */}
      <section className="flex-1 min-h-0 sivam-hero-shell rounded-3xl border border-sanctuary-mist/20 relative overflow-hidden flex flex-col">
        {/* Top Greeting & Minimal Status/Control Row */}
        <header className="px-5 sm:px-7 pt-5 sm:pt-6 pb-1 flex flex-wrap items-start justify-between gap-3 z-10 shrink-0">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-sanctuary-light leading-tight">
              {greeting}, {displayName}.
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-sanctuary-mist/90">
              Here with you — pause, unpack your thoughts, or speak anytime.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Subtle Voice / Language Metadata (mirrors HerbaRAJ top-right indicator) */}
            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-black/20 border border-sanctuary-mist/15 px-3 py-1.5 text-xs text-sanctuary-dew/95">
              <span
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  voiceConnected || dictating ? 'bg-emerald-300 animate-pulse' : 'bg-sanctuary-dew/80'
                }`}
                aria-hidden="true"
              />
              <span>
                Voice: <strong className="font-semibold text-sanctuary-light">{db.settings.voiceName || 'Zephyr'}</strong>
                {' · '}
                <span className={dictateLang === 'ta-IN' ? 'font-tamil' : ''}>{voiceDisplayLang}</span>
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
              <span className="hidden sm:inline">{avatarPaused ? 'Resume' : 'Pause'}</span>
            </button>
          </div>
        </header>

        {/* Dominant Centered Floating 2D / Rive Avatar Canvas */}
        <div className="flex-1 min-h-0 flex items-center justify-center px-4 pb-4">
          <HerbaAvatar
            state={assistantState}
            animationState={activeAnimationState}
            statusDetail={statusDetail}
            style={db.settings.avatarStyle}
            emotion={avatarEmotion}
            moodMode={selectedMoodMode}
            micMuted={micMuted}
            voiceMuted={!db.settings.speakResponses}
            reducedMotion={Boolean(db.settings.reducedMotion)}
            rivUrl={db.settings.customRivUrl || ''}
            audioLevelRef={audioLevelRef}
            previewTalkNonce={lipSyncNonce}
            size={360}
            responsive
          />
        </div>

        {/* Subtle Floating Reply Whisper & Inline Confirmation Badge (when chat drawer is closed) */}
        {showFloatingWhisper && (
          <div className="absolute bottom-4 left-4 right-20 sm:left-6 sm:right-24 z-20 pointer-events-none flex justify-start">
            <div className="pointer-events-auto max-w-xl w-full rounded-2xl bg-[#163039]/92 backdrop-blur-md border border-sanctuary-mist/25 px-4 py-3 text-sanctuary-light shadow-xl">
              {liveDraftText ? (
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{liveDraftText}</p>
              ) : isBusy ? (
                <p className="text-xs text-sanctuary-mist">Thinking with you...</p>
              ) : latestAssistantMsg ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className={`text-sm leading-relaxed line-clamp-3 whitespace-pre-wrap ${
                        hasTamilScript(latestAssistantMsg.text) ? 'font-tamil' : ''
                      }`}
                    >
                      {latestAssistantMsg.text}
                    </p>
                    <button
                      type="button"
                      onClick={() => setDismissedPreviewId(latestAssistantMsg.id)}
                      aria-label="Dismiss reply preview"
                      className="text-sanctuary-mist/70 hover:text-sanctuary-light p-0.5 transition cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {renderAgenticBadge(latestAssistantMsg, true)}
                  <div className="mt-2 flex items-center justify-between text-[11px] text-sanctuary-mist/80">
                    <span>SIVAM · AI Companion</span>
                    <button
                      type="button"
                      onClick={() => setChatDrawerOpen(true)}
                      className="font-semibold text-sanctuary-dew hover:underline cursor-pointer"
                    >
                      Open conversation
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}

        {/* Bottom-Right Floating Circular Chat Stream Toggle (Signature HerbaRAJ Detail) */}
        <button
          type="button"
          onClick={() => setChatDrawerOpen((open) => !open)}
          aria-expanded={chatDrawerOpen}
          aria-label={chatDrawerOpen ? 'Close conversation panel' : 'Open conversation panel'}
          title={chatDrawerOpen ? 'Close conversation' : 'Open conversation stream'}
          className="absolute bottom-4 right-4 sm:bottom-5 sm:right-5 z-30 h-12 w-12 rounded-full bg-[#132931] hover:bg-[#1A3944] border border-sanctuary-mist/25 text-sanctuary-light shadow-xl flex items-center justify-center transition cursor-pointer"
        >
          {chatDrawerOpen ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
          {!chatDrawerOpen && hasUserSpoken && (
            <span
              className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-sanctuary-dew"
              aria-hidden="true"
            />
          )}
        </button>

        {/* Slide-Over Frosted Conversation Drawer inside the Hero Stage */}
        {chatDrawerOpen && (
          <div
            role="dialog"
            aria-label="Conversation stream"
            className="absolute inset-y-3 right-3 z-30 w-[calc(100%-1.5rem)] sm:w-[410px] md:w-[440px] rounded-2xl bg-sanctuary-paper/97 backdrop-blur-md text-sanctuary-ink border border-sanctuary-border shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="px-4 py-3 bg-white/85 border-b border-sanctuary-border flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-sm font-bold text-sanctuary-ink">Conversation</p>
                <p className="text-[11px] text-sanctuary-muted truncate">
                  AI Companion · Not a therapist or emergency service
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
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        entry.crisisFlag
                          ? 'bg-red-50 border border-red-200 text-red-950'
                          : isUser
                          ? 'bg-sanctuary-deep text-sanctuary-light'
                          : isSystem
                          ? 'bg-sanctuary-dew/65 border border-sanctuary-border text-sanctuary-ink text-xs'
                          : 'bg-white border border-sanctuary-border text-sanctuary-ink'
                      }`}
                    >
                      <p className={`whitespace-pre-wrap ${hasTamilScript(entry.text) ? 'font-tamil' : ''}`}>
                        {entry.text}
                      </p>

                      {renderAgenticBadge(entry, false)}

                      <div
                        className={`mt-1.5 flex items-center justify-between gap-3 text-[10px] tabular-nums ${
                          isUser ? 'text-sanctuary-mist/85' : 'text-sanctuary-muted'
                        }`}
                      >
                        <span>
                          {isUser ? displayName : isSystem ? 'Notice' : 'SIVAM · AI'} ·{' '}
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
                    <p className="mt-1 text-[10px] text-sanctuary-pine">SIVAM · speaking live</p>
                  </div>
                </div>
              )}

              {isBusy && !liveDraftText && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-white border border-sanctuary-border px-3.5 py-2 text-xs text-sanctuary-muted">
                    Thinking with you...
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

            {/* Quiet AI Disclosure Footer Inside Drawer */}
            <div className="px-4 py-2 bg-sanctuary-dew/45 border-t border-sanctuary-border flex items-center gap-1.5 text-[10px] text-sanctuary-muted shrink-0">
              <Info className="w-3 h-3 text-sanctuary-pine shrink-0" />
              <span>AI emotional-support &amp; guided self-help · Auto-captured actions can always be undone.</span>
            </div>
          </div>
        )}
      </section>

      {/* ── 2. HERBARAJ-INSPIRED 2-ROW BOTTOM COMMAND DOCK ── */}
      <section className="shrink-0 sivam-command-bar rounded-2xl border border-sanctuary-mist/20 px-3 sm:px-4 py-3 space-y-2.5">
        {/* Row 1: 3 Quick-Pulse Prompt Chips with Subtle Scroll Chevrons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollQuickPulses(-1)}
            aria-label="Scroll prompts left"
            className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg bg-black/20 hover:bg-black/30 border border-sanctuary-mist/15 text-sanctuary-mist hover:text-sanctuary-light transition cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={quickPulseRef}
            className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar"
          >
            {ANBU_QUICK_PULSES.slice(0, 3).map((pulse) => (
              <button
                key={pulse.label}
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setAvatarPaused(false);
                  setDismissedPreviewId(null);
                  onChangeMoodMode(pulse.targetMood);
                  onSendMessage(pulse.label, pulse.targetMood);
                }}
                className="shrink-0 whitespace-nowrap rounded-xl bg-black/20 hover:bg-white/12 border border-sanctuary-mist/20 px-3.5 py-1.5 text-xs font-medium text-sanctuary-light transition cursor-pointer disabled:opacity-50"
              >
                {pulse.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => scrollQuickPulses(1)}
            aria-label="Scroll prompts right"
            className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg bg-black/20 hover:bg-black/30 border border-sanctuary-mist/15 text-sanctuary-mist hover:text-sanctuary-light transition cursor-pointer shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Row 2: Unified Message & Voice Input Bar */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          {/* Language Toggle (EN / தமிழ்) */}
          <button
            type="button"
            onClick={() => setDictateLang((l) => (l === 'en-IN' ? 'ta-IN' : 'en-IN'))}
            title="Switch dictation language between English and Tamil"
            className="rounded-xl bg-black/20 hover:bg-white/12 border border-sanctuary-mist/20 px-3 py-2.5 text-xs font-semibold text-sanctuary-dew transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            {dictateLang === 'ta-IN' ? 'தமிழ்' : 'EN'}
          </button>

          {/* Speech-to-Text Dictation Button */}
          <button
            type="button"
            onClick={toggleWebSpeechDictation}
            disabled={isBusy}
            aria-label={dictating ? 'Stop voice dictation' : 'Dictate message with microphone'}
            title={dictating ? 'Stop dictation' : `Speak to type (${voiceDisplayLang})`}
            className={`inline-flex items-center justify-center rounded-xl p-2.5 border transition cursor-pointer shrink-0 disabled:opacity-45 ${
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
                : 'Ask SIVAM by text or voice...'
            }
            disabled={isBusy}
            className="flex-1 min-w-0 rounded-xl bg-[#132931]/90 border border-sanctuary-mist/20 px-4 py-2.5 text-sm text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
          />

          {/* Sound Output Toggle (matches HerbaRAJ speaker icon next to Send) */}
          <button
            type="button"
            onClick={onToggleSpeakResponses}
            aria-pressed={!db.settings.speakResponses}
            title={db.settings.speakResponses ? 'Mute spoken replies' : 'Unmute spoken replies'}
            className={`inline-flex items-center justify-center rounded-xl p-2.5 border transition cursor-pointer shrink-0 ${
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
            disabled={!inputText.trim() || isBusy}
            aria-label="Send message"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/14 hover:bg-white/22 border border-sanctuary-mist/25 text-sanctuary-light px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>

          {/* Primary Start Voice / End Voice Button (matches HerbaRAJ bottom-right CTA) */}
          {!voiceConnected ? (
            <button
              type="button"
              onClick={() => {
                setAvatarPaused(false);
                onStartVoice();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-bold hover:opacity-95 transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">Start Voice</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleMicMute}
                title={micMuted ? 'Unmute live microphone' : 'Mute live microphone'}
                aria-label={micMuted ? 'Unmute live microphone' : 'Mute live microphone'}
                className={`inline-flex items-center justify-center rounded-xl p-2.5 border transition cursor-pointer ${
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
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sanctuary-amber text-white px-3.5 py-2.5 text-xs sm:text-sm font-bold hover:opacity-95 transition cursor-pointer whitespace-nowrap"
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
