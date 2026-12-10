import React, { useState } from 'react';
import {
  BellOff,
  Box,
  Check,
  Clock,
  Cloud,
  Download,
  FileJson,
  FileText,
  Globe,
  HeartHandshake,
  LogOut,
  Mic,
  PhoneCall,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  User,
  Volume2,
} from 'lucide-react';
import type {
  AvatarStyle,
  CheckInSchedule,
  CompanionSettings,
  ConversationLanguageMode,
  CountryCode,
  NavPage,
  PersonaCalibration,
  SivamDatabase,
  SivamMoodMode,
  TrustedContact,
  UserProfile,
} from '../types';
import { CRISIS_DIRECTORIES } from '../services/crisisController';
import {
  buildPersonaPreviewSample,
  DEFAULT_CHECKIN_SCHEDULE,
  DEFAULT_PERSONA_CALIBRATION,
} from '../services/anbuAgent';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { HerbaAvatar } from '../components/HerbaAvatar';

export interface SivamSettingsPageProps {
  db: SivamDatabase;
  isSignedIn: boolean;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onUpdateSettings: (patch: Partial<CompanionSettings>) => Promise<void>;
  onOpenOptionalSignIn: () => void;
  onSignOut: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onClearChatHistory: () => void;
  onWipeMemories: () => Promise<void>;
  onResetAllData: () => Promise<void>;
  onSpeakPreview?: (text: string) => void;
  onNavigate?: (page: NavPage) => void;
}

const AVATAR_OPTIONS: Array<{ id: AvatarStyle; label: string; description: string }> = [
  {
    id: 'sivam_rive',
    label: 'SIVAM Classic · Wavy Hair (2D)',
    description: 'Background-free 2D companion in terracotta tee with swept wavy hair, eye tracking & lip-sync',
  },
  {
    id: 'sivam_curly',
    label: 'SIVAM Warm · Curly Hair (2D)',
    description: 'Background-free 2D companion in raglan baseball tee with curly hair, bright smile & lip-sync',
  },
  {
    id: 'minimal_boy',
    label: 'Warm Companion · Glasses (2D)',
    description: 'Calm HerbaRAJ-style 2D friend with glasses & headphones',
  },
  {
    id: 'handsome_boy',
    label: 'Friendly Guide (2D)',
    description: 'Expressive animated HerbaRAJ-style 2D portrait',
  },
  {
    id: 'cute_robot',
    label: 'Gentle Bot (2D)',
    description: 'Soft glowing visor companion with warm expressions',
  },
  {
    id: 'holo_blob',
    label: 'Calm Aura (2D)',
    description: 'Organic floating light orb synced to voice',
  },
];

const VOICE_OPTIONS = [
  { id: 'Zephyr', label: 'Zephyr · Warm & steady (Default)' },
  { id: 'Aoede', label: 'Aoede · Soft & gentle' },
  { id: 'Kore', label: 'Kore · Clear & calm' },
  { id: 'Puck', label: 'Puck · Friendly & conversational' },
  { id: 'Charon', label: 'Charon · Deep & grounded' },
  { id: 'Fenrir', label: 'Fenrir · Reassuring & warm' },
];

export const SivamSettingsPage: React.FC<SivamSettingsPageProps> = ({
  db,
  isSignedIn,
  onUpdateProfile,
  onUpdateSettings,
  onOpenOptionalSignIn,
  onSignOut,
  onExportJson,
  onExportMarkdown,
  onClearChatHistory,
  onWipeMemories,
  onResetAllData,
  onSpeakPreview,
  onNavigate,
}) => {
  const [name, setName] = useState(db.profile.name);
  const [countryCode, setCountryCode] = useState<CountryCode>(db.profile.countryCode);
  const [savedProfile, setSavedProfile] = useState(false);
  const [rivUrlInput, setRivUrlInput] = useState(db.settings.customRivUrl || '');
  const [savedRiv, setSavedRiv] = useState(false);

  // Live Persona Preview state
  const [previewMood, setPreviewMood] = useState<SivamMoodMode>(0);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [previewBubble, setPreviewBubble] = useState<{ text: string; label: string } | null>(null);

  // Trusted Contact composer
  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Confirmations for selective/full resets
  const [confirmAction, setConfirmAction] = useState<'chat' | 'memories' | 'all' | null>(null);
  const [resetBanner, setResetBanner] = useState<string | null>(null);

  const calibration: PersonaCalibration = {
    ...DEFAULT_PERSONA_CALIBRATION,
    ...(db.settings.personaCalibration || {}),
  };

  const schedule: CheckInSchedule = {
    ...DEFAULT_CHECKIN_SCHEDULE,
    ...(db.settings.checkInSchedule || {}),
  };

  const trustedContacts: TrustedContact[] = db.settings.trustedContacts || [];
  const convMode: ConversationLanguageMode = db.settings.conversationMode || 'auto';
  const micLang = db.settings.micLanguage || 'en-IN';
  const voiceRate = db.settings.voiceRate ?? 1.0;
  const voicePitch = db.settings.voicePitch ?? 1.0;
  const regionDir = CRISIS_DIRECTORIES[db.profile.countryCode] || CRISIS_DIRECTORIES.IN;

  const updateCalibration = (patch: Partial<PersonaCalibration>) => {
    void onUpdateSettings({
      personaCalibration: { ...calibration, ...patch },
    });
  };

  const updateSchedule = (patch: Partial<CheckInSchedule>) => {
    void onUpdateSettings({
      checkInSchedule: { ...schedule, ...patch },
    });
  };

  const handleTestPersonaPreview = () => {
    const sample = buildPersonaPreviewSample(calibration, convMode, db.profile.name);
    setPreviewMood(sample.moodMode);
    setPreviewNonce((n) => n + 1);
    setPreviewBubble({ text: sample.text, label: sample.label });
    if (db.settings.speakResponses && onSpeakPreview) {
      onSpeakPreview(sample.text);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({
      name: name.trim() || 'Friend',
      countryCode,
    });
    setSavedProfile(true);
    window.setTimeout(() => setSavedProfile(false), 2400);
  };

  const handleAddTrustedContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim() || trustedContacts.length >= 2) return;
    const next: TrustedContact[] = [
      ...trustedContacts,
      {
        id: `contact-${Date.now()}`,
        name: contactName.trim(),
        relation: contactRelation.trim() || 'Trusted Person',
        phone: contactPhone.trim(),
      },
    ];
    void onUpdateSettings({ trustedContacts: next });
    setContactName('');
    setContactRelation('');
    setContactPhone('');
  };

  const handleRemoveTrustedContact = (id: string) => {
    void onUpdateSettings({
      trustedContacts: trustedContacts.filter((c) => c.id !== id),
    });
  };

  const handleConfirmReset = async () => {
    if (confirmAction === 'chat') {
      onClearChatHistory();
      setResetBanner('Chat history cleared cleanly.');
    } else if (confirmAction === 'memories') {
      await onWipeMemories();
      setResetBanner('Learned memories wiped.');
    } else if (confirmAction === 'all') {
      await onResetAllData();
      setResetBanner('All personal data reset to a fresh sanctuary.');
    }
    setConfirmAction(null);
    window.setTimeout(() => setResetBanner(null), 3000);
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#477C83]">
          Persona · Voice · Rhythm · Sovereignty
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#234653] mt-1">
          Settings &amp; Controls
        </h1>
        <p className="mt-1 text-sm text-[#58747D]">
          Tune SIVAM’s emotional blend, 2D/Rive companion avatar, language &amp; voice, proactive check-ins, safety anchors, and complete data ownership.
        </p>
        {onNavigate && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('journal')}
              className="rounded-full bg-[#F8F4EC] border border-[#B9D0CE] px-3.5 py-1.5 text-xs font-semibold text-[#234653] hover:bg-white transition"
            >
              Core Memory Ledger ({db.memories.length})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="rounded-full bg-[#F8F4EC] border border-[#B9D0CE] px-3.5 py-1.5 text-xs font-semibold text-[#234653] hover:bg-white transition"
            >
              Mood &amp; Progress ({db.moodCheckIns.length})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('exercises')}
              className="rounded-full bg-[#F8F4EC] border border-[#B9D0CE] px-3.5 py-1.5 text-xs font-semibold text-[#234653] hover:bg-white transition"
            >
              Guided Exercises
            </button>
          </div>
        )}
      </header>

      {/* ================= 1. PERSONA & EMOTIONAL TONE CALIBRATION + LIVE AVATAR ================= */}
      <section className="rounded-3xl bg-[#F8F4EC] border border-[#B9D0CE]/85 p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#234653] flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#477C83]" />
              <span>Persona &amp; Emotional Tone Calibration</span>
            </h2>
            <p className="text-xs text-[#58747D] mt-0.5">
              Blend SIVAM’s four voices in real time and test how your companion feels immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={handleTestPersonaPreview}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full bg-[#234653] hover:bg-[#1B3741] text-[#F8F4EC] px-4 py-2 text-xs font-semibold shadow-sm transition"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Test Persona Preview</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-5 items-start">
          {/* Live Interactive Avatar Preview wired to moodMode + previewTalkNonce */}
          <div className="space-y-2.5">
            <div className="rounded-2xl bg-gradient-to-b from-[#234653] to-[#1A3640] border border-[#234653]/25 p-3 flex items-center justify-center h-[215px] overflow-hidden">
              <HerbaAvatar
                style={db.settings.avatarStyle}
                state={previewNonce > 0 ? 'speaking' : 'idle'}
                emotion={previewMood === 1 ? 'caring' : previewMood === 2 ? 'happy' : 'calm'}
                moodMode={previewMood}
                previewTalkNonce={previewNonce}
                reducedMotion={Boolean(db.settings.reducedMotion)}
                rivUrl={db.settings.customRivUrl || ''}
                size={158}
                responsive
              />
            </div>

            <div>
              <label
                htmlFor="sivam-avatar-select"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#58747D] mb-1"
              >
                Avatar Character
              </label>
              <select
                id="sivam-avatar-select"
                value={db.settings.avatarStyle === 'sivam_3d' ? 'sivam_rive' : db.settings.avatarStyle}
                onChange={(e) => onUpdateSettings({ avatarStyle: e.target.value as AvatarStyle })}
                className="w-full rounded-xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs font-semibold text-[#234653] cursor-pointer"
              >
                {AVATAR_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 4 Tone Sliders */}
          <div className="space-y-3.5">
            {(
              [
                {
                  key: 'momWarmth',
                  label: 'Nurturing Mom Warmth',
                  hint: 'Protective, gentle comfort when you’re exhausted or low',
                },
                {
                  key: 'friendHype',
                  label: 'Best Friend Hype',
                  hint: 'Warm encouragement & reminding you of real past wins',
                },
                {
                  key: 'playfulWit',
                  label: 'Playful Sarcasm / Wit',
                  hint: 'Lighthearted roasting when overthinking or procrastinating',
                },
                {
                  key: 'chiefDirectness',
                  label: 'Chief-of-Staff Directness',
                  hint: 'Proactively breaking down plans & capturing tasks',
                },
              ] as Array<{ key: keyof PersonaCalibration; label: string; hint: string }>
            ).map((slider) => (
              <div key={slider.key} className="rounded-2xl bg-white/90 border border-[#D4E2E1] px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#234653]">{slider.label}</span>
                  <span className="text-xs font-bold tabular-nums text-[#477C83]">
                    {calibration[slider.key]}%
                  </span>
                </div>
                <p className="text-[11px] text-[#668087] mt-0.5">{slider.hint}</p>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={calibration[slider.key]}
                  onChange={(e) =>
                    updateCalibration({ [slider.key]: Number(e.target.value) })
                  }
                  className="w-full mt-2 accent-[#477C83] cursor-pointer"
                />
              </div>
            ))}
          </div>
        </div>

        {previewBubble && (
          <div className="rounded-2xl border border-[#477C83]/35 bg-[#EFF6F5] px-4 py-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#477C83]">
              Live Preview · {previewBubble.label} (moodMode = {previewMood})
            </p>
            <p className="text-sm text-[#234653] leading-relaxed">“{previewBubble.text}”</p>
          </div>
        )}

        {/* Custom Rive (.riv) + Reduced Motion */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="rounded-2xl border border-[#D4E2E1] bg-white/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#234653]">
                <Box className="w-3.5 h-3.5 text-[#477C83]" />
                <span>Custom Rive (.riv) State Machine</span>
              </div>
              {db.settings.customRivUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setRivUrlInput('');
                    void onUpdateSettings({ customRivUrl: '', avatarStyle: 'sivam_rive' });
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#477C83] hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="url"
                value={rivUrlInput}
                onChange={(e) => setRivUrlInput(e.target.value)}
                placeholder="/anbe_sivam.riv"
                className="flex-1 min-w-0 rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] px-2.5 py-1.5 text-xs text-[#234653]"
              />
              <button
                type="button"
                onClick={() => {
                  void onUpdateSettings({ customRivUrl: rivUrlInput.trim(), avatarStyle: 'sivam_rive' });
                  setSavedRiv(true);
                  window.setTimeout(() => setSavedRiv(false), 2000);
                }}
                className="rounded-xl bg-[#234653] text-white px-3 py-1.5 text-xs font-semibold"
              >
                {savedRiv ? 'Applied' : 'Load'}
              </button>
              <label className="rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#234653] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept=".riv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const blobUrl = URL.createObjectURL(file);
                    setRivUrlInput(blobUrl);
                    void onUpdateSettings({ customRivUrl: blobUrl, avatarStyle: 'sivam_rive' });
                  }}
                />
              </label>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E2E1] bg-white/80 px-4 py-3 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-[#234653]">Reduced Motion</p>
              <p className="text-[11px] text-[#668087]">
                Minimizes head sway and ambient halo movement for visual stillness.
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(db.settings.reducedMotion)}
              onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
              className="h-4 w-4 accent-[#477C83]"
            />
          </label>
        </div>
      </section>

      {/* ================= 2. LANGUAGE & VOICE PREFERENCES ================= */}
      <section className="rounded-3xl bg-[#F8F4EC] border border-[#B9D0CE]/85 p-5 sm:p-6 space-y-4 shadow-sm">
        <h2 className="text-base font-bold text-[#234653] flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-[#477C83]" />
          <span>Language &amp; Voice Preferences</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#58747D] mb-1 flex items-center gap-1">
              <Globe className="w-3.5 h-3.5" />
              <span>Default Conversation Mode</span>
            </label>
            <select
              value={convMode}
              onChange={(e) => {
                const mode = e.target.value as ConversationLanguageMode;
                void onUpdateSettings({
                  conversationMode: mode,
                  speechLanguage: mode === 'ta' ? 'ta-IN' : mode === 'en' ? 'en-IN' : 'auto',
                });
              }}
              className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653]"
            >
              <option value="auto">Auto-Match User (English · தமிழ் · Tanglish)</option>
              <option value="en">English</option>
              <option value="ta">Tamil (தமிழ்)</option>
              <option value="tanglish">Natural Tanglish</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#58747D] mb-1 flex items-center gap-1">
              <Mic className="w-3.5 h-3.5" />
              <span>Microphone Recognition Language</span>
            </label>
            <select
              value={micLang}
              onChange={(e) =>
                onUpdateSettings({ micLanguage: e.target.value as 'en-IN' | 'ta-IN' })
              }
              className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653]"
            >
              <option value="en-IN">English · India (en-IN — great for Tanglish)</option>
              <option value="ta-IN">Tamil · India (ta-IN — தமிழ்)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#58747D] mb-1">
              Voice Persona
            </label>
            <select
              value={db.settings.voiceName}
              onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
              className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653]"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white border border-[#D4E2E1] px-3.5 py-2.5">
            <div>
              <div className="flex justify-between text-[11px] font-semibold text-[#234653]">
                <span>Speed</span>
                <span className="tabular-nums text-[#477C83]">{voiceRate.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.25}
                step={0.05}
                value={voiceRate}
                onChange={(e) => onUpdateSettings({ voiceRate: Number(e.target.value) })}
                className="w-full mt-1.5 accent-[#477C83]"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] font-semibold text-[#234653]">
                <span>Pitch</span>
                <span className="tabular-nums text-[#477C83]">{voicePitch.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.2}
                step={0.05}
                value={voicePitch}
                onChange={(e) => onUpdateSettings({ voicePitch: Number(e.target.value) })}
                className="w-full mt-1.5 accent-[#477C83]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E2E1] bg-white px-4 py-3 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-[#234653]">Spoken Replies (TTS)</p>
              <p className="text-[11px] text-[#668087]">Read replies aloud with live lip-sync</p>
            </div>
            <input
              type="checkbox"
              checked={db.settings.speakResponses}
              onChange={(e) => onUpdateSettings({ speakResponses: e.target.checked })}
              className="h-4 w-4 accent-[#477C83]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E2E1] bg-white px-4 py-3 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-[#234653]">Ask Before Offering Advice</p>
              <p className="text-[11px] text-[#668087]">Listen and validate first in Reflect Mode</p>
            </div>
            <input
              type="checkbox"
              checked={db.settings.askPermissionBeforeAdvice}
              onChange={(e) => onUpdateSettings({ askPermissionBeforeAdvice: e.target.checked })}
              className="h-4 w-4 accent-[#477C83]"
            />
          </label>
        </div>
      </section>

      {/* ================= 3. PROACTIVE CHECK-IN RHYTHM & QUIET HOURS ================= */}
      <section className="rounded-3xl bg-[#F8F4EC] border border-[#B9D0CE]/85 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#234653] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#477C83]" />
              <span>Proactive Check-In Rhythm &amp; Quiet Hours</span>
            </h2>
            <p className="text-xs text-[#58747D] mt-0.5">
              Choose when Anbu may gently check in—and protect your uninterrupted quiet hours.
            </p>
          </div>
          <button
            type="button"
            onClick={() => updateSchedule({ pausedAll: !schedule.pausedAll })}
            className={`inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full px-4 py-2 text-xs font-semibold border transition ${
              schedule.pausedAll
                ? 'bg-[#C9826B] text-white border-[#C9826B]'
                : 'bg-white text-[#234653] border-[#B9D0CE] hover:bg-[#E9DCC8]/50'
            }`}
          >
            <BellOff className="w-3.5 h-3.5" />
            {schedule.pausedAll ? 'All Proactive Nudges Paused' : 'Pause All Proactive Nudges'}
          </button>
        </div>

        <div className={`space-y-2.5 ${schedule.pausedAll ? 'opacity-50 pointer-events-none' : ''}`}>
          {(
            [
              {
                enKey: 'morningEnabled',
                timeKey: 'morningTime',
                label: 'Morning Intention Check',
                desc: 'Soft morning hello & choosing 1–2 light priorities',
              },
              {
                enKey: 'afternoonEnabled',
                timeKey: 'afternoonTime',
                label: 'Afternoon Energy & Hydration Nudge',
                desc: 'Quick water, breath, and shoulder-drop check',
              },
              {
                enKey: 'eveningEnabled',
                timeKey: 'eveningTime',
                label: 'Evening Wind-Down & Story Reflection',
                desc: 'Weave today’s 3-sentence chapter & celebrate small wins',
              },
            ] as const
          ).map((row) => (
            <div
              key={row.enKey}
              className="rounded-2xl border border-[#D4E2E1] bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule[row.enKey]}
                  onChange={(e) => updateSchedule({ [row.enKey]: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-[#477C83]"
                />
                <div>
                  <p className="text-xs font-bold text-[#234653]">{row.label}</p>
                  <p className="text-[11px] text-[#668087]">{row.desc}</p>
                </div>
              </label>
              <input
                type="time"
                value={schedule[row.timeKey]}
                onChange={(e) => updateSchedule({ [row.timeKey]: e.target.value })}
                className="rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] px-3 py-1.5 text-xs font-semibold text-[#234653] self-start sm:self-auto"
              />
            </div>
          ))}

          {/* Quiet Mode / DND */}
          <div className="rounded-2xl border border-[#DFCEB5] bg-[#FBF7F0] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={schedule.quietHoursEnabled}
                onChange={(e) => updateSchedule({ quietHoursEnabled: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[#477C83]"
              />
              <div>
                <p className="text-xs font-bold text-[#234653]">Quiet Mode / Do Not Disturb</p>
                <p className="text-[11px] text-[#668087]">
                  Zero proactive check-ins or reminder nudges during your protected rest window.
                </p>
              </div>
            </label>
            <div className="flex items-center gap-2 text-xs text-[#234653]">
              <input
                type="time"
                value={schedule.quietStart}
                onChange={(e) => updateSchedule({ quietStart: e.target.value })}
                className="rounded-xl border border-[#DFCEB5] bg-white px-2.5 py-1.5 text-xs font-semibold"
              />
              <span>to</span>
              <input
                type="time"
                value={schedule.quietEnd}
                onChange={(e) => updateSchedule({ quietEnd: e.target.value })}
                className="rounded-xl border border-[#DFCEB5] bg-white px-2.5 py-1.5 text-xs font-semibold"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ================= 4. SAFETY, CRISIS ANCHORS & TRUSTED PERSONAL CONTACTS ================= */}
      <section className="rounded-3xl bg-[#F8F4EC] border border-[#B9D0CE]/85 p-5 sm:p-6 space-y-4 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-[#234653] flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-[#C9826B]" />
            <span>Safety, Crisis Anchors &amp; Trusted Personal Contacts</span>
          </h2>
          <p className="text-xs text-[#58747D] mt-0.5">
            Save 1–2 trusted people so Anbu can surface their direct call/text buttons immediately if you ever hit a heavy distress moment.
          </p>
        </div>

        {/* Saved Trusted Contacts */}
        {trustedContacts.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {trustedContacts.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-[#D4E2E1] bg-white p-3.5 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-bold text-[#234653]">{c.name}</p>
                  <p className="text-xs text-[#58747D]">
                    {c.relation} · <span className="tabular-nums font-medium">{c.phone}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveTrustedContact(c.id)}
                  className="p-1.5 text-[#8FA5AB] hover:text-[#B85D43]"
                  aria-label="Remove trusted contact"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {trustedContacts.length < 2 && (
          <form onSubmit={handleAddTrustedContact} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              required
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Trusted person’s name"
              className="sm:col-span-4 rounded-2xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs text-[#234653]"
            />
            <input
              type="text"
              value={contactRelation}
              onChange={(e) => setContactRelation(e.target.value)}
              placeholder="Relation (e.g., Sister, Best Friend)"
              className="sm:col-span-3 rounded-2xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs text-[#234653]"
            />
            <input
              type="tel"
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Phone number"
              className="sm:col-span-3 rounded-2xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs text-[#234653]"
            />
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-full bg-[#234653] text-[#F8F4EC] py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Save
            </button>
          </form>
        )}

        {/* Clear 24/7 Helplines & Transparent AI Disclosure */}
        <div className="rounded-2xl border border-[#DFCEB5] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-xs font-bold text-[#234653] flex items-center gap-1.5">
              <PhoneCall className="w-3.5 h-3.5 text-[#477C83]" />
              <span>24/7 Human Crisis Helplines ({regionDir.countryName})</span>
            </p>
            <span className="text-[11px] font-semibold text-[#58747D]">
              Emergency: {regionDir.emergencyNumber}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#F8F4EC] border border-[#E4D8C5] p-3">
              <p className="font-bold text-[#234653]">Tele-MANAS (India 24/7 Mental Health)</p>
              <p className="text-[#477C83] font-semibold mt-0.5 tabular-nums">
                14416 / 1-800-891-4416
              </p>
            </div>
            <div className="rounded-xl bg-[#F8F4EC] border border-[#E4D8C5] p-3">
              <p className="font-bold text-[#234653]">Kiran Mental Health Helpline (India)</p>
              <p className="text-[#477C83] font-semibold mt-0.5 tabular-nums">1800-599-0019</p>
            </div>
          </div>
          <p className="text-[11px] text-[#58747D] leading-relaxed flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-[#C9826B] shrink-0 mt-0.5" />
            <span>
              <strong>Transparent AI Disclosure:</strong> Anbe — SIVAM is an AI emotional-support companion designed for reflection, gentle mindfulness, and daily rhythm. It is <strong>not</strong> a licensed therapist, medical professional, or emergency crisis service.
            </span>
          </p>
        </div>
      </section>

      {/* ================= 5. PROFILE & LOCATION ================= */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl bg-[#F8F4EC] border border-[#B9D0CE]/85 p-5 sm:p-6 space-y-4 shadow-sm"
      >
        <h2 className="text-base font-bold text-[#234653] flex items-center gap-2">
          <User className="w-4 h-4 text-[#477C83]" />
          <span>Profile &amp; Helpline Region</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#58747D] mb-1">
              Preferred Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#58747D] mb-1">
              Country / Region (for local helplines)
            </label>
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value as CountryCode)}
              className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653]"
            >
              {Object.values(CRISIS_DIRECTORIES).map((dir) => (
                <option key={dir.code} value={dir.code}>
                  {dir.countryName} (Emergency: {dir.emergencyNumber})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#234653] text-[#F8F4EC] px-5 py-2 text-xs font-semibold hover:bg-[#1B3741] transition"
          >
            {savedProfile ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Saved</span>
              </>
            ) : (
              <span>Save Profile</span>
            )}
          </button>
        </div>
      </form>

      {/* ================= 6. DATA SOVEREIGNTY, PRIVACY & CLOUD SYNC ================= */}
      <section className="rounded-3xl bg-[#F8F4EC] border border-[#B9D0CE]/85 p-5 sm:p-6 space-y-5 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-[#234653] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#477C83]" />
            <span>Data Sovereignty, Privacy &amp; Sync</span>
          </h2>
          <p className="text-xs text-[#58747D] mt-0.5">
            Your story belongs strictly to you. Export everything in readable Markdown or JSON, control cloud sync, or selectively wipe data anytime.
          </p>
        </div>

        {/* Memory Enable Toggle */}
        <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E2E1] bg-white px-4 py-3 cursor-pointer">
          <div>
            <p className="text-xs font-bold text-[#234653]">Allow Anbu to Remember Context</p>
            <p className="text-[11px] text-[#668087]">
              When off, Anbu never saves new memories or recalls prior Ledger notes.
            </p>
          </div>
          <input
            type="checkbox"
            checked={db.settings.memoryEnabled}
            onChange={(e) => onUpdateSettings({ memoryEnabled: e.target.checked })}
            className="h-4 w-4 accent-[#477C83]"
          />
        </label>

        {/* Export My Story & Data (Markdown + JSON) */}
        <div className="rounded-2xl border border-[#D4E2E1] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#234653] flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5 text-[#477C83]" />
              <span>Export My Story &amp; Data</span>
            </p>
            <p className="text-[11px] text-[#668087] mt-0.5">
              Includes your Life Pillars, Rhythm &amp; Tasks, Living Stories, Private Sanctuary, Receipts of Resilience, and Core Memories.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportMarkdown}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#234653] hover:bg-[#1B3741] text-[#F8F4EC] px-3.5 py-2 text-xs font-semibold transition"
            >
              <FileText className="w-3.5 h-3.5" />
              Markdown (.md)
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-white text-[#234653] px-3.5 py-2 text-xs font-semibold transition"
            >
              <FileJson className="w-3.5 h-3.5 text-[#477C83]" />
              JSON (.json)
            </button>
          </div>
        </div>

        {/* Cloud Sync Toggle + PWA Install */}
        <div className="rounded-2xl border border-[#D4E2E1] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#234653] flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-[#477C83]" />
              <span>Storage &amp; Cloud Sync Mode</span>
            </p>
            <p className="text-[11px] text-[#668087] mt-0.5">
              {isSignedIn
                ? `Cloud Sync active (${db.profile.email}) · Synced alongside local device backup`
                : 'Local-Only Device Mode · Your reflections stay privately in this browser'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton variant="light" />
            {isSignedIn ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#B9D0CE] px-3.5 py-2 text-xs font-semibold text-[#234653] hover:bg-[#F8F4EC]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Switch to Local-Only
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenOptionalSignIn}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#477C83] hover:bg-[#3A686E] text-white px-4 py-2 text-xs font-semibold"
              >
                <Cloud className="w-3.5 h-3.5" />
                Enable Firebase Cloud Sync
              </button>
            )}
          </div>
        </div>

        {/* Selective & Full Reset Controls */}
        <div className="rounded-2xl border border-[#E6CFC6] bg-[#FDF8F5] p-4 space-y-3">
          <p className="text-xs font-bold text-[#8E4B37]">Selective &amp; Full Reset Controls</p>

          {resetBanner && (
            <p className="text-xs font-semibold text-[#477C83]">{resetBanner}</p>
          )}

          {confirmAction ? (
            <div className="rounded-xl bg-white border border-[#E6CFC6] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs text-[#234653] font-medium">
                {confirmAction === 'chat'
                  ? 'Clear all conversation messages from Anbu chat? Your pillars, journal, and memories stay intact.'
                  : confirmAction === 'memories'
                  ? 'Wipe all learned items in your Core Memory Ledger? This cannot be undone.'
                  : 'Reset ALL personal data (chats, journal, receipts, tasks, custom pillars, memories) to a fresh start?'}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#58747D]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="rounded-full bg-[#B85D43] text-white px-4 py-1.5 text-xs font-semibold"
                >
                  Confirm Reset
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction('chat')}
                className="rounded-full border border-[#DFC7BE] bg-white hover:bg-[#FAF0EC] px-3.5 py-1.5 text-xs font-semibold text-[#7E4332]"
              >
                Clear Chat History
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('memories')}
                className="rounded-full border border-[#DFC7BE] bg-white hover:bg-[#FAF0EC] px-3.5 py-1.5 text-xs font-semibold text-[#7E4332]"
              >
                Wipe Learned Memories
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('all')}
                className="inline-flex items-center gap-1 rounded-full bg-[#B85D43] hover:bg-[#9E4C35] text-white px-3.5 py-1.5 text-xs font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset All Data
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
