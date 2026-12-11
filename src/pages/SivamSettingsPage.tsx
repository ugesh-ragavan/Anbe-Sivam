import React, { useState } from 'react';
import {
  BellOff,
  Check,
  Cloud,
  Copy,
  Download,
  FileJson,
  FileText,
  KeyRound,
  LogOut,
  Mic,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Trash2,
  Tv,
  UserCheck,
  UserX,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  ActivationCodeRecord,
  AdminUserRecord,
  AvatarStyle,
  CheckInSchedule,
  CompanionSettings,
  ConversationLanguageMode,
  MicInputMode,
  NavPage,
  PersonaCalibration,
  SivamDatabase,
  SivamMoodMode,
  TrustedContact,
  UserProfile,
} from '../types';
import {
  ADMIN_ACTIVATION_CODE,
  ADMIN_EMAIL,
  USER_ACTIVATION_CODE,
} from '../services/sivamFirestore';
import {
  buildPersonaPreviewSample,
  DEFAULT_CHECKIN_SCHEDULE,
  DEFAULT_PERSONA_CALIBRATION,
  detectToneBalancePreset,
  SIVAM_VOICE_OPTIONS,
  TONE_BALANCE_PRESETS,
  type ToneBalancePreset,
} from '../services/anbuAgent';
import { HerbaAvatar } from '../components/HerbaAvatar';

export interface SivamSettingsPageProps {
  db: SivamDatabase;
  isSignedIn: boolean;
  isAdmin?: boolean;
  currentUid?: string;
  userEmail?: string;
  adminUsers?: AdminUserRecord[];
  usersLoading?: boolean;
  onRefreshUsers?: () => Promise<void>;
  onUpdateUserAccess?: (
    targetUid: string,
    patch: { disabled?: boolean; activated?: boolean; role?: 'member' | 'admin' }
  ) => Promise<void>;
  activationCodes?: ActivationCodeRecord[];
  codesLoading?: boolean;
  onRefreshActivationCodes?: () => Promise<void>;
  onCreateActivationCode?: (input: {
    customCode?: string;
    label: string;
    maxUses: number;
    grantsRole?: 'member' | 'admin';
  }) => Promise<ActivationCodeRecord>;
  onToggleActivationCode?: (code: string, active: boolean) => Promise<void>;
  onDeleteActivationCode?: (code: string) => Promise<void>;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onUpdateSettings: (patch: Partial<CompanionSettings>) => Promise<void>;
  onChangeVoice?: (voiceName: string) => void;
  onOpenOptionalSignIn: () => void;
  onSignOut: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onClearChatHistory: () => void;
  onWipeMemories: () => Promise<void>;
  onResetAllData: () => Promise<void>;
  onSpeakPreview?: (text: string, overrideVoiceName?: string) => void;
  onOpenCrisisSupport?: () => void;
  onNavigate?: (page: NavPage) => void;
}

const AVATAR_OPTIONS: Array<{ id: AvatarStyle; label: string }> = [
  { id: 'sivam_rive', label: 'SIVAM Classic · Wavy Hair' },
  { id: 'sivam_curly', label: 'SIVAM Warm · Curly Hair' },
  { id: 'minimal_boy', label: 'Warm Companion · Glasses' },
  { id: 'handsome_boy', label: 'Friendly Guide' },
  { id: 'cute_robot', label: 'Gentle Bot' },
  { id: 'holo_blob', label: 'Calm Aura' },
];

export const SivamSettingsPage: React.FC<SivamSettingsPageProps> = ({
  db,
  isSignedIn,
  isAdmin = false,
  currentUid,
  userEmail,
  adminUsers = [],
  usersLoading = false,
  onRefreshUsers,
  onUpdateUserAccess,
  activationCodes = [],
  codesLoading = false,
  onRefreshActivationCodes,
  onCreateActivationCode,
  onToggleActivationCode,
  onDeleteActivationCode,
  onUpdateProfile,
  onUpdateSettings,
  onChangeVoice,
  onOpenOptionalSignIn,
  onSignOut,
  onExportJson,
  onExportMarkdown,
  onClearChatHistory,
  onWipeMemories,
  onResetAllData,
  onSpeakPreview,
  onOpenCrisisSupport,
}) => {
  const [name, setName] = useState(db.profile.name);
  const [savedName, setSavedName] = useState(false);

  // Live Tone Preview state
  const [previewMood, setPreviewMood] = useState<SivamMoodMode>(0);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [previewText, setPreviewText] = useState<string | null>(null);

  // Trusted Contact inputs
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Admin Users management state
  const [userSearch, setUserSearch] = useState('');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [userActionError, setUserActionError] = useState<string | null>(null);

  // Admin Activation Code Generator state
  const [codeLabel, setCodeLabel] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [codeMaxUses, setCodeMaxUses] = useState<number>(1);
  const [codeRole, setCodeRole] = useState<'member' | 'admin'>('member');
  const [creatingCode, setCreatingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Reset confirmation
  const [confirmAction, setConfirmAction] = useState<'chat' | 'memories' | 'all' | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const calibration: PersonaCalibration = {
    ...DEFAULT_PERSONA_CALIBRATION,
    ...(db.settings.personaCalibration || {}),
  };
  const activeTone: ToneBalancePreset = detectToneBalancePreset(calibration);

  const schedule: CheckInSchedule = {
    ...DEFAULT_CHECKIN_SCHEDULE,
    ...(db.settings.checkInSchedule || {}),
  };

  const trustedContacts: TrustedContact[] = db.settings.trustedContacts || [];
  const convMode: ConversationLanguageMode = db.settings.conversationMode || 'auto';
  const micInputMode: MicInputMode = db.settings.micInputMode || 'auto';
  const selectedVoice = db.settings.voiceName || 'Zephyr';

  const updateSchedule = (patch: Partial<CheckInSchedule>) => {
    void onUpdateSettings({
      checkInSchedule: { ...schedule, ...patch },
    });
  };

  const handleSelectTone = (preset: ToneBalancePreset) => {
    const found = TONE_BALANCE_PRESETS.find((t) => t.id === preset);
    if (!found) return;
    void onUpdateSettings({ personaCalibration: found.calibration });
    const sample = buildPersonaPreviewSample(found.calibration, convMode, db.profile.name);
    setPreviewMood(sample.moodMode);
    setPreviewText(null);
  };

  const handlePreviewTone = () => {
    const sample = buildPersonaPreviewSample(calibration, convMode, db.profile.name);
    setPreviewMood(sample.moodMode);
    setPreviewNonce((n) => n + 1);
    setPreviewText(sample.text);
    if (onSpeakPreview) {
      onSpeakPreview(sample.text);
    }
  };

  const handleTestVoice = () => {
    const friendName = db.profile.name && db.profile.name !== 'Friend' ? db.profile.name : '';
    const sampleText =
      convMode === 'tanglish'
        ? friendName
          ? `Hey ${friendName}! Saptingala? Naan Anbu — innaiku chill-aa pesi super-aa plan pannalaam!`
          : `Hey machan! Saptingala? Naan Anbu — innaiku chill-aa pesi super-aa plan pannalaam!`
        : convMode === 'ta'
        ? 'வணக்கம் நண்பா! நான் அன்பு — இன்னைக்கு உங்க நாள் எப்படி போகுது?'
        : friendName
        ? `Hey ${friendName}! I'm Anbu — ready to chat, hype you up, and tackle today together.`
        : `Hey friend! I'm Anbu — ready to chat, hype you up, and tackle today together.`;
    setPreviewNonce((n) => n + 1);
    onSpeakPreview?.(sampleText, selectedVoice);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({ name: name.trim() || 'Friend' });
    setSavedName(true);
    window.setTimeout(() => setSavedName(false), 2000);
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim() || trustedContacts.length >= 2) return;
    void onUpdateSettings({
      trustedContacts: [
        ...trustedContacts,
        {
          id: `contact-${Date.now()}`,
          name: contactName.trim(),
          relation: 'Trusted Contact',
          phone: contactPhone.trim(),
        },
      ],
    });
    setContactName('');
    setContactPhone('');
  };

  const handleRemoveContact = (id: string) => {
    void onUpdateSettings({
      trustedContacts: trustedContacts.filter((c) => c.id !== id),
    });
  };

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateActivationCode) return;
    setCodeError(null);
    setCreatingCode(true);
    try {
      const created = await onCreateActivationCode({
        customCode: customCode.trim() || undefined,
        label: codeLabel.trim() || (codeRole === 'admin' ? 'Admin Invite' : 'Member Invite'),
        maxUses: codeMaxUses,
        grantsRole: codeRole,
      });
      setCodeLabel('');
      setCustomCode('');
      setCodeMaxUses(1);
      setCodeRole('member');
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(created.code).catch(() => undefined);
        setCopiedCode(created.code);
        window.setTimeout(() => setCopiedCode(null), 2000);
      }
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Failed to create activation code.');
    } finally {
      setCreatingCode(false);
    }
  };

  const handleToggleUserDisabled = async (u: AdminUserRecord) => {
    if (!onUpdateUserAccess) return;
    setUserActionError(null);
    setUpdatingUid(u.uid);
    try {
      await onUpdateUserAccess(u.uid, { disabled: !u.disabled });
    } catch (err) {
      setUserActionError(err instanceof Error ? err.message : 'Could not update user access.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleApprovePendingUser = async (u: AdminUserRecord) => {
    if (!onUpdateUserAccess) return;
    setUserActionError(null);
    setUpdatingUid(u.uid);
    try {
      await onUpdateUserAccess(u.uid, { activated: true, disabled: false });
    } catch (err) {
      setUserActionError(err instanceof Error ? err.message : 'Could not activate user.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const filteredAdminUsers = adminUsers.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.activationCodeUsed || '').toLowerCase().includes(q)
    );
  });

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => undefined);
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleConfirmReset = async () => {
    if (confirmAction === 'chat') {
      onClearChatHistory();
      setResetNotice('Chat history cleared.');
    } else if (confirmAction === 'memories') {
      await onWipeMemories();
      setResetNotice('Saved memories cleared.');
    } else if (confirmAction === 'all') {
      await onResetAllData();
      setResetNotice('All personal data reset.');
    }
    setConfirmAction(null);
    window.setTimeout(() => setResetNotice(null), 2800);
  };

  return (
    <div className="space-y-6 pb-12 max-w-3xl mx-auto">
      <header>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#234653] tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-[#58747D] mt-1">
          Tune Anbu’s voice, vibe, check-ins, and account access so it fits your everyday flow.
        </p>
      </header>

      {/* ── 1. LANGUAGE, VOICE & COMPANION ── */}
      <section className="rounded-3xl bg-white border border-[#D4E2E1] p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-bold text-[#234653]">Language &amp; Voice</h2>

        <div className="grid grid-cols-1 md:grid-cols-[164px_1fr] gap-5 items-center">
          {/* Compact Live Companion Avatar Preview */}
          <div className="rounded-2xl bg-gradient-to-b from-[#234653] to-[#1A3640] p-2.5 flex items-center justify-center h-[174px] overflow-hidden">
            <HerbaAvatar
              style={db.settings.avatarStyle}
              state={previewNonce > 0 ? 'speaking' : 'idle'}
              emotion={
                previewMood === 1
                  ? 'caring'
                  : previewMood === 2
                  ? 'excited'
                  : previewMood === 3
                  ? 'happy'
                  : 'calm'
              }
              moodMode={previewMood}
              previewTalkNonce={previewNonce}
              reducedMotion={Boolean(db.settings.reducedMotion)}
              rivUrl={db.settings.customRivUrl || ''}
              size={134}
              responsive
            />
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sivam-language-select"
                  className="block text-xs font-semibold text-[#58747D] mb-1"
                >
                  Default Language
                </label>
                <select
                  id="sivam-language-select"
                  value={convMode}
                  onChange={(e) => {
                    const mode = e.target.value as ConversationLanguageMode;
                    void onUpdateSettings({
                      conversationMode: mode,
                      speechLanguage:
                        mode === 'ta' ? 'ta-IN' : mode === 'en' ? 'en-IN' : 'auto',
                      micLanguage: mode === 'ta' ? 'ta-IN' : 'en-IN',
                    });
                  }}
                  className="w-full rounded-2xl border border-[#B9D0CE] bg-[#F8F4EC] px-3.5 py-2.5 text-sm text-[#234653] cursor-pointer"
                >
                  <option value="auto">Auto-Match</option>
                  <option value="en">English</option>
                  <option value="ta">Tamil (தமிழ்)</option>
                  <option value="tanglish">Tanglish (Tamil in English letters)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="sivam-avatar-dropdown"
                  className="block text-xs font-semibold text-[#58747D] mb-1"
                >
                  Companion Avatar
                </label>
                <select
                  id="sivam-avatar-dropdown"
                  value={
                    db.settings.avatarStyle === 'sivam_3d'
                      ? 'sivam_rive'
                      : db.settings.avatarStyle
                  }
                  onChange={(e) =>
                    onUpdateSettings({ avatarStyle: e.target.value as AvatarStyle })
                  }
                  className="w-full rounded-2xl border border-[#B9D0CE] bg-[#F8F4EC] px-3.5 py-2.5 text-sm text-[#234653] cursor-pointer"
                >
                  {AVATAR_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Companion Voice Selector + Test Voice */}
            <div>
              <label
                htmlFor="sivam-voice-select"
                className="block text-xs font-semibold text-[#58747D] mb-1"
              >
                Companion Voice
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Volume2 className="w-4 h-4 text-[#477C83] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="sivam-voice-select"
                    value={selectedVoice}
                    onChange={(e) => {
                      const nextVoice = e.target.value;
                      if (onChangeVoice) {
                        onChangeVoice(nextVoice);
                      } else {
                        void onUpdateSettings({ voiceName: nextVoice });
                      }
                    }}
                    className="w-full rounded-2xl border border-[#B9D0CE] bg-[#F8F4EC] pl-9 pr-3.5 py-2.5 text-sm text-[#234653] cursor-pointer"
                  >
                    {SIVAM_VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.tagline}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleTestVoice}
                  className="inline-flex items-center gap-1.5 min-h-[42px] rounded-2xl border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-[#EFF6F5] text-[#234653] px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Play className="w-3.5 h-3.5 text-[#477C83]" />
                  <span>Test</span>
                </button>
              </div>
            </div>

            {/* Display Name & Spoken Voice Replies */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <form onSubmit={handleSaveName}>
                <label
                  htmlFor="sivam-display-name"
                  className="block text-xs font-semibold text-[#58747D] mb-1"
                >
                  Display Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="sivam-display-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    placeholder="What should Anbu call you?"
                    className="flex-1 min-w-0 rounded-2xl border border-[#B9D0CE] bg-[#F8F4EC] px-3.5 py-2 text-sm text-[#234653]"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-2xl bg-[#234653] hover:bg-[#1A3640] text-[#F8F4EC] px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    {savedName ? <Check className="w-3.5 h-3.5" /> : 'Save'}
                  </button>
                </div>
              </form>

              <label className="flex items-center gap-3 rounded-2xl border border-[#E4ECEB] bg-[#F8F4EC]/60 px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={db.settings.speakResponses}
                  onChange={(e) =>
                    onUpdateSettings({ speakResponses: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#477C83] shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#234653]">Spoken Voice Replies</p>
                  <p className="text-[11px] text-[#6B8086] truncate">
                    Read replies aloud with lip-sync
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Cross-Device Mic Input Mode */}
        <div className="pt-4 border-t border-[#ECF2F1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#234653] flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-[#477C83]" />
              <span>Mic Input Mode</span>
            </p>
            <p className="text-xs text-[#6B8086] mt-0.5">
              Switch to TV-Safe on Android or Smart TV browsers to prevent call-routing audio conflicts.
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label="Mic Input Mode"
            className="inline-flex rounded-2xl border border-[#B9D0CE] bg-[#F8F4EC] p-1 shrink-0 self-start sm:self-auto"
          >
            <button
              type="button"
              role="radio"
              aria-checked={micInputMode === 'auto'}
              onClick={() => void onUpdateSettings({ micInputMode: 'auto' })}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                micInputMode === 'auto'
                  ? 'bg-[#234653] text-[#F8F4EC] shadow-xs'
                  : 'text-[#58747D] hover:text-[#234653]'
              }`}
            >
              Auto
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={micInputMode === 'tv_safe'}
              onClick={() => void onUpdateSettings({ micInputMode: 'tv_safe' })}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                micInputMode === 'tv_safe'
                  ? 'bg-[#234653] text-[#F8F4EC] shadow-xs'
                  : 'text-[#58747D] hover:text-[#234653]'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>TV-Safe Mic Mode</span>
            </button>
          </div>
        </div>
      </section>

      {/* ── 2. TONE BALANCE (4-OPTION STYLE SELECTOR) ── */}
      <section className="rounded-3xl bg-white border border-[#D4E2E1] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#234653]">Tone Balance</h2>
            <p className="text-xs text-[#58747D] mt-0.5">
              Pick Anbu’s everyday energy — it naturally adapts to your mood.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePreviewTone}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-[#EFF6F5] text-[#234653] px-3 py-2 text-xs font-semibold cursor-pointer shrink-0"
          >
            <Play className="w-3.5 h-3.5 text-[#477C83]" />
            <span>Preview</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {TONE_BALANCE_PRESETS.map((preset) => {
            const selected = activeTone === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectTone(preset.id)}
                className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
                  selected
                    ? 'border-[#234653] bg-[#EFF6F5]'
                    : 'border-[#DCE6E5] bg-[#F8F4EC]/50 hover:bg-[#F8F4EC]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#234653]">{preset.label}</span>
                  {selected && <Check className="w-4 h-4 text-[#477C83]" />}
                </div>
                <p className="text-xs text-[#58747D] mt-1 leading-relaxed">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        {previewText && (
          <p className="text-sm text-[#234653] bg-[#F8F4EC] rounded-2xl px-4 py-3 leading-relaxed">
            “{previewText}”
          </p>
        )}
      </section>

      {/* ── 3. CHECK-IN NUDGES & QUIET MODE ── */}
      <section className="rounded-3xl bg-white border border-[#D4E2E1] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#234653]">Check-In Nudges</h2>
            <p className="text-xs text-[#58747D] mt-0.5">
              Friendly pings to start and wrap up your day — pause anytime with Quiet Mode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => updateSchedule({ pausedAll: !schedule.pausedAll })}
            className={`inline-flex items-center gap-2 self-start sm:self-auto min-h-[40px] rounded-2xl px-4 py-2 text-xs font-semibold border transition cursor-pointer ${
              schedule.pausedAll
                ? 'bg-[#C9826B] text-white border-[#C9826B]'
                : 'bg-[#F8F4EC] text-[#234653] border-[#B9D0CE] hover:bg-[#EFF6F5]'
            }`}
          >
            <BellOff className="w-3.5 h-3.5" />
            <span>{schedule.pausedAll ? 'Quiet Mode On' : 'Quiet Mode Off'}</span>
          </button>
        </div>

        <div
          className={`divide-y divide-[#ECF2F1] ${
            schedule.pausedAll ? 'opacity-45 pointer-events-none' : ''
          }`}
        >
          <div className="py-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={schedule.morningEnabled}
                onChange={(e) => updateSchedule({ morningEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#477C83]"
              />
              <div>
                <p className="text-sm font-semibold text-[#234653]">Morning Kickoff</p>
                <p className="text-xs text-[#6B8086]">
                  Quick hello to pick 1–2 easy wins for the day
                </p>
              </div>
            </label>
            <input
              type="time"
              value={schedule.morningTime}
              onChange={(e) => updateSchedule({ morningTime: e.target.value })}
              className="rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] px-3 py-1.5 text-xs font-semibold text-[#234653]"
            />
          </div>

          <div className="py-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={schedule.eveningEnabled}
                onChange={(e) => updateSchedule({ eveningEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#477C83]"
              />
              <div>
                <p className="text-sm font-semibold text-[#234653]">Evening Wrap-Up</p>
                <p className="text-xs text-[#6B8086]">
                  Capture today’s highlight and leave anything unfinished for tomorrow
                </p>
              </div>
            </label>
            <input
              type="time"
              value={schedule.eveningTime}
              onChange={(e) => updateSchedule({ eveningTime: e.target.value })}
              className="rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] px-3 py-1.5 text-xs font-semibold text-[#234653]"
            />
          </div>
        </div>
      </section>

      {/* ── 4A. ADMIN USER ACCESS MANAGEMENT (VISIBLE ONLY TO ADMIN) ── */}
      {isAdmin && (
        <section className="rounded-3xl bg-white border border-[#B9D0CE] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#234653] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#477C83]" />
                <span>Users &amp; Access Control</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#234653] text-[#F8F4EC]">
                  {adminUsers.length} {adminUsers.length === 1 ? 'User' : 'Users'}
                </span>
              </h2>
              <p className="text-xs text-[#58747D] mt-0.5">
                View all registered members and enable or disable their access anytime.
              </p>
            </div>
            {onRefreshUsers && (
              <button
                type="button"
                onClick={() => void onRefreshUsers()}
                disabled={usersLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-[#EFF6F5] px-3 py-1.5 text-xs font-semibold text-[#234653] cursor-pointer disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            )}
          </div>

          {userActionError && (
            <div className="rounded-2xl bg-[#FDF2EE] border border-[#E5B8A8] px-3.5 py-2 text-xs text-[#8E3B25]">
              {userActionError}
            </div>
          )}

          {/* Quick Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B8086] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name, email, or code..."
              className="w-full rounded-2xl border border-[#C6D8D6] bg-[#F8F4EC] pl-10 pr-3.5 py-2 text-xs text-[#234653] placeholder:text-[#7E949A]"
            />
          </div>

          {filteredAdminUsers.length === 0 ? (
            <p className="text-xs text-[#6B8086] py-2">
              {usersLoading ? 'Loading users...' : 'No users match your search.'}
            </p>
          ) : (
            <ul className="divide-y divide-[#ECF2F1]">
              {filteredAdminUsers.map((u) => {
                const isSelf = u.uid === currentUid;
                const isPrimaryAdmin = u.email.toLowerCase() === ADMIN_EMAIL;
                const canModify = !isSelf && !isPrimaryAdmin;
                const busyRow = updatingUid === u.uid;
                const statusBadge = u.disabled
                  ? { label: 'Disabled', cls: 'bg-[#F8EAE4] text-[#9E4C35]' }
                  : u.activated
                  ? { label: 'Enabled', cls: 'bg-[#E5F2EE] text-[#286455]' }
                  : { label: 'Pending Code', cls: 'bg-[#EFECE4] text-[#6B8086]' };

                return (
                  <li
                    key={u.uid}
                    className="py-3 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#234653] truncate">
                          {u.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            u.role === 'admin'
                              ? 'bg-[#234653] text-[#F8F4EC]'
                              : 'bg-[#EFF6F5] text-[#477C83] border border-[#D4E2E1]'
                          }`}
                        >
                          {u.role === 'admin' ? 'Admin' : 'User'}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadge.cls}`}
                        >
                          {statusBadge.label}
                        </span>
                        {u.activationCodeUsed && (
                          <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F8F4EC] border border-[#DCE6E5] text-[#58747D]">
                            {u.activationCodeUsed}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6B8086] mt-0.5 truncate">
                        {u.email}
                        {isSelf ? ' · You' : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {canModify && !u.activated && !u.disabled && (
                        <button
                          type="button"
                          disabled={busyRow}
                          onClick={() => void handleApprovePendingUser(u)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#B7DBD0] bg-[#ECF6F3] hover:bg-[#DFF0EA] px-2.5 py-1.5 text-[11px] font-semibold text-[#1E5649] cursor-pointer disabled:opacity-50"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Activate</span>
                        </button>
                      )}
                      {canModify ? (
                        <button
                          type="button"
                          disabled={busyRow}
                          onClick={() => void handleToggleUserDisabled(u)}
                          className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold border transition cursor-pointer disabled:opacity-50 ${
                            u.disabled
                              ? 'border-[#B7DBD0] bg-[#ECF6F3] hover:bg-[#DFF0EA] text-[#1E5649]'
                              : 'border-[#E5B8A8] bg-[#FDF2EE] hover:bg-[#F9E3DB] text-[#8E3B25]'
                          }`}
                        >
                          {u.disabled ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>{busyRow ? '...' : 'Enable'}</span>
                            </>
                          ) : (
                            <>
                              <UserX className="w-3.5 h-3.5" />
                              <span>{busyRow ? '...' : 'Disable'}</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#8FA5AB] px-2">
                          Protected
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* ── 4B. ADMIN ACTIVATION CODES (VISIBLE ONLY TO ADMIN) ── */}
      {isAdmin && (
        <section className="rounded-3xl bg-white border border-[#B9D0CE] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#234653] flex items-center gap-2">
                <Ticket className="w-4 h-4 text-[#477C83]" />
                <span>Activation Codes</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#234653] text-[#F8F4EC]">
                  Admin
                </span>
              </h2>
              <p className="text-xs text-[#58747D] mt-0.5">
                Share the built-in 6-digit codes below or generate custom invite codes.
              </p>
            </div>
            {onRefreshActivationCodes && (
              <button
                type="button"
                onClick={() => void onRefreshActivationCodes()}
                disabled={codesLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-[#EFF6F5] px-3 py-1.5 text-xs font-semibold text-[#234653] cursor-pointer disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${codesLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            )}
          </div>

          {/* Standard Built-in 6-Digit Codes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#EFF6F5] border border-[#B9D0CE] px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#477C83]">
                  Admin 6-Digit Code
                </p>
                <p className="font-mono text-base font-extrabold tracking-widest text-[#234653] mt-0.5">
                  {ADMIN_ACTIVATION_CODE}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyCode(ADMIN_ACTIVATION_CODE)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#B9D0CE] bg-white hover:bg-[#F8F4EC] px-2.5 py-1.5 text-[11px] font-semibold text-[#234653] cursor-pointer"
              >
                {copiedCode === ADMIN_ACTIVATION_CODE ? (
                  <>
                    <Check className="w-3 h-3 text-[#286455]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-[#477C83]" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-2xl bg-[#F8F4EC] border border-[#DCE6E5] px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#58747D]">
                  Normal User 6-Digit Code
                </p>
                <p className="font-mono text-base font-extrabold tracking-widest text-[#234653] mt-0.5">
                  {USER_ACTIVATION_CODE}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyCode(USER_ACTIVATION_CODE)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#C6D8D6] bg-white hover:bg-[#EFF6F5] px-2.5 py-1.5 text-[11px] font-semibold text-[#234653] cursor-pointer"
              >
                {copiedCode === USER_ACTIVATION_CODE ? (
                  <>
                    <Check className="w-3 h-3 text-[#286455]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-[#477C83]" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {codeError && (
            <div className="rounded-2xl bg-[#FDF2EE] border border-[#E5B8A8] px-3.5 py-2 text-xs text-[#8E3B25]">
              {codeError}
            </div>
          )}

          {/* Create Custom Activation Code Form */}
          <form
            onSubmit={handleGenerateCode}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-2xl bg-[#F8F4EC] border border-[#DCE6E5] p-3.5"
          >
            <div className="sm:col-span-3">
              <label
                htmlFor="admin-code-label"
                className="block text-[11px] font-semibold text-[#58747D] mb-1"
              >
                Label / Note
              </label>
              <input
                id="admin-code-label"
                type="text"
                value={codeLabel}
                onChange={(e) => setCodeLabel(e.target.value)}
                placeholder="e.g. For Priya"
                maxLength={80}
                className="w-full rounded-xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs text-[#234653]"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="admin-custom-code"
                className="block text-[11px] font-semibold text-[#58747D] mb-1"
              >
                Custom Code
              </label>
              <input
                id="admin-custom-code"
                type="text"
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                placeholder="Auto-generate"
                maxLength={32}
                className="w-full rounded-xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs font-mono uppercase text-[#234653] placeholder:font-sans placeholder:normal-case"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="admin-code-role"
                className="block text-[11px] font-semibold text-[#58747D] mb-1"
              >
                Role
              </label>
              <select
                id="admin-code-role"
                value={codeRole}
                onChange={(e) => setCodeRole(e.target.value === 'admin' ? 'admin' : 'member')}
                className="w-full rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-2 text-xs font-semibold text-[#234653] cursor-pointer"
              >
                <option value="member">User</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="admin-code-uses"
                className="block text-[11px] font-semibold text-[#58747D] mb-1"
              >
                Max Uses
              </label>
              <select
                id="admin-code-uses"
                value={codeMaxUses}
                onChange={(e) => setCodeMaxUses(Number(e.target.value) || 1)}
                className="w-full rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-2 text-xs font-semibold text-[#234653] cursor-pointer"
              >
                <option value={1}>1 use</option>
                <option value={5}>5 uses</option>
                <option value={10}>10 uses</option>
                <option value={25}>25 uses</option>
                <option value={50}>50 uses</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creatingCode}
                className="w-full min-h-[34px] inline-flex items-center justify-center gap-1 rounded-xl bg-[#234653] hover:bg-[#1A3640] text-[#F8F4EC] px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{creatingCode ? '...' : 'Create'}</span>
              </button>
            </div>
          </form>

          {/* Custom Codes List */}
          {activationCodes.length > 0 && (
            <ul className="divide-y divide-[#ECF2F1]">
              {activationCodes.map((item) => {
                const exhausted = item.usedCount >= item.maxUses;
                const statusLabel = !item.active
                  ? 'Paused'
                  : exhausted
                  ? 'Used Up'
                  : 'Active';
                return (
                  <li
                    key={item.code}
                    className="py-3 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs sm:text-sm font-bold text-[#234653] tracking-wider">
                          {item.code}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            item.grantsRole === 'admin'
                              ? 'bg-[#234653] text-[#F8F4EC]'
                              : 'bg-[#EFF6F5] text-[#477C83]'
                          }`}
                        >
                          {item.grantsRole === 'admin' ? 'Admin' : 'User'}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            !item.active
                              ? 'bg-[#EFECE4] text-[#6B8086]'
                              : exhausted
                              ? 'bg-[#F8EAE4] text-[#9E4C35]'
                              : 'bg-[#E5F2EE] text-[#286455]'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6B8086] mt-0.5">
                        {item.label || 'Member Invite'} ·{' '}
                        <span className="font-semibold tabular-nums text-[#234653]">
                          {item.usedCount} / {item.maxUses}
                        </span>{' '}
                        used
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(item.code)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#C6D8D6] bg-[#F8F4EC] hover:bg-[#EFF6F5] px-2.5 py-1.5 text-[11px] font-semibold text-[#234653] cursor-pointer"
                        title="Copy activation code"
                      >
                        {copiedCode === item.code ? (
                          <>
                            <Check className="w-3 h-3 text-[#286455]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-[#477C83]" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {onToggleActivationCode && (
                        <button
                          type="button"
                          onClick={() => void onToggleActivationCode(item.code, !item.active)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#DCE6E5] bg-white hover:bg-[#F8F4EC] px-2.5 py-1.5 text-[11px] font-semibold text-[#58747D] cursor-pointer"
                          title={item.active ? 'Pause code' : 'Enable code'}
                        >
                          {item.active ? (
                            <PauseCircle className="w-3.5 h-3.5" />
                          ) : (
                            <PlayCircle className="w-3.5 h-3.5 text-[#286455]" />
                          )}
                          <span>{item.active ? 'Pause' : 'Enable'}</span>
                        </button>
                      )}

                      {onDeleteActivationCode && (
                        <button
                          type="button"
                          onClick={() => void onDeleteActivationCode(item.code)}
                          aria-label={`Delete code ${item.code}`}
                          className="p-1.5 rounded-xl text-[#8FA5AB] hover:text-[#B85D43] hover:bg-[#FDF2EE] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* ── 5. SAFETY, ACCOUNT & PRIVACY ── */}
      <section className="rounded-3xl bg-white border border-[#D4E2E1] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#234653]">Safety &amp; Privacy</h2>
          {onOpenCrisisSupport && (
            <button
              type="button"
              onClick={onOpenCrisisSupport}
              className="text-xs font-semibold text-[#B85D43] hover:underline cursor-pointer"
            >
              Open 24/7 Support Card
            </button>
          )}
        </div>

        {/* Non-Medical Companion Notice */}
        <div className="rounded-2xl bg-[#F8F4EC] border border-[#DCE6E5] px-4 py-3 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#C9826B] shrink-0 mt-0.5" />
          <p className="text-xs text-[#4C6872] leading-relaxed">
            <strong className="font-semibold text-[#234653]">Companion Notice:</strong> Anbe — SIVAM is an AI companion for everyday motivation, reflection, and daily rhythm — not a licensed therapist, doctor, or emergency service.
          </p>
        </div>

        {/* Trusted Contact */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold text-[#234653]">Trusted Contact</p>
            <p className="text-xs text-[#6B8086]">
              Shown immediately with a quick call button if a crisis check-in is ever triggered.
            </p>
          </div>

          {trustedContacts.length > 0 && (
            <ul className="divide-y divide-[#ECF2F1]">
              {trustedContacts.map((c) => (
                <li key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#234653]">{c.name}</p>
                    <a
                      href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}
                      className="text-xs text-[#477C83] font-medium hover:underline tabular-nums"
                    >
                      {c.phone}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveContact(c.id)}
                    aria-label="Remove trusted contact"
                    className="p-1.5 text-[#8FA5AB] hover:text-[#B85D43] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {trustedContacts.length < 2 && (
            <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Name (e.g., Amma, Best Friend)"
                className="sm:col-span-5 rounded-2xl border border-[#B9D0CE] bg-[#F8F4EC] px-3.5 py-2 text-xs text-[#234653]"
              />
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Phone number"
                className="sm:col-span-5 rounded-2xl border border-[#B9D0CE] bg-[#F8F4EC] px-3.5 py-2 text-xs text-[#234653]"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-2xl bg-[#234653] text-[#F8F4EC] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          )}
        </div>

        {/* Account & Access */}
        <div className="pt-4 border-t border-[#ECF2F1] flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#234653] flex items-center gap-1.5">
              {isAdmin ? (
                <ShieldCheck className="w-4 h-4 text-[#477C83]" />
              ) : (
                <KeyRound className="w-4 h-4 text-[#477C83]" />
              )}
              <span>Account &amp; Cloud Sync</span>
              {isSignedIn && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EFF6F5] text-[#234653] border border-[#C6D8D6]">
                  {isAdmin ? 'Admin' : 'Activated'}
                </span>
              )}
            </p>
            <p className="text-xs text-[#6B8086] mt-0.5">
              {isSignedIn
                ? `Signed in as ${userEmail || db.profile.email}${
                    db.profile.activationCodeUsed
                      ? ` · Code ${db.profile.activationCodeUsed}`
                      : ''
                  }`
                : 'Not signed in'}
            </p>
          </div>
          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFC7BE] bg-[#FDF8F5] hover:bg-[#FAF0EC] px-3.5 py-2 text-xs font-semibold text-[#8E4B37] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenOptionalSignIn}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-[#EFF6F5] px-3.5 py-2 text-xs font-semibold text-[#234653] cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-[#477C83]" />
              <span>Log In</span>
            </button>
          )}
        </div>

        {/* 1-Click Export Data */}
        <div className="pt-4 border-t border-[#ECF2F1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#234653] flex items-center gap-1.5">
              <Download className="w-4 h-4 text-[#477C83]" />
              <span>Export Your Data</span>
            </p>
            <p className="text-xs text-[#6B8086]">
              Download your pillars, stories, notes, Win Wall, and memories in one click.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] hover:bg-[#EFF6F5] text-[#234653] px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5 text-[#477C83]" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={onExportMarkdown}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-[#234653] hover:bg-[#1A3640] text-[#F8F4EC] px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Markdown</span>
            </button>
          </div>
        </div>

        {/* Clear Memory & Reset Data Controls */}
        <div className="pt-4 border-t border-[#ECF2F1] space-y-3">
          <p className="text-sm font-semibold text-[#8E4B37]">Reset Memory &amp; Data</p>

          {resetNotice && (
            <p className="text-xs font-semibold text-[#477C83]">{resetNotice}</p>
          )}

          {confirmAction ? (
            <div className="rounded-2xl bg-[#FDF8F5] border border-[#E6CFC6] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#234653] font-medium">
                {confirmAction === 'chat'
                  ? 'Clear all messages from Anbu chat?'
                  : confirmAction === 'memories'
                  ? 'Clear everything in What SIVAM Remembers?'
                  : 'Reset all personal data (chats, stories, quests, custom pillars, memories)?'}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-[#58747D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="rounded-xl bg-[#B85D43] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Confirm
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction('chat')}
                className="rounded-xl border border-[#DFC7BE] bg-white hover:bg-[#FAF0EC] px-3.5 py-2 text-xs font-semibold text-[#7E4332] cursor-pointer"
              >
                Clear Chat
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('memories')}
                className="rounded-xl border border-[#DFC7BE] bg-white hover:bg-[#FAF0EC] px-3.5 py-2 text-xs font-semibold text-[#7E4332] cursor-pointer"
              >
                Clear Memory
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('all')}
                className="inline-flex items-center gap-1 rounded-xl bg-[#B85D43] hover:bg-[#9E4C35] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset All Data</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
