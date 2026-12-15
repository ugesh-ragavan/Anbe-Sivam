import React, { useState } from 'react';
import {
  AlertTriangle,
  BellOff,
  Check,
  Cloud,
  Copy,
  Crown,
  Download,
  Eye,
  FileJson,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Mic,
  Palette,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Tv,
  UserCheck,
  UserX,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ActivationCodeRecord,
  AdminUserRecord,
  AvatarStyle,
  CheckInSchedule,
  CompanionSettings,
  ConversationLanguageMode,
  MaintenanceModeState,
  MicInputMode,
  NavPage,
  PersonaCalibration,
  SivamDatabase,
  SivamMoodMode,
  TrustedContact,
  UiThemeId,
  UserProfile,
} from '../types';
import {
  ADMIN_ACTIVATION_CODE,
  ADMIN_EMAIL,
  REQUEST_ACCESS_ACTIVATION_CODE,
  USER_ACTIVATION_CODE,
} from '../services/sivamFirestore';
import {
  buildPersonaPreviewSample,
  DEFAULT_CHECKIN_SCHEDULE,
  DEFAULT_PERSONA_CALIBRATION,
  detectToneBalancePreset,
  getVoiceOptionsForAvatar,
  isFemaleAvatar,
  isMaleAvatar,
  isRobotAvatar,
  resolveEffectiveVoiceName,
  resolveVoiceForAvatarChange,
  TONE_BALANCE_PRESETS,
  type ToneBalancePreset,
} from '../services/anbuAgent';
import {
  applySivamTheme,
  DEFAULT_UI_THEME_ID,
  getSivamTheme,
  getStoredSivamThemeId,
  SIVAM_THEMES,
} from '../services/sivamThemes';
import {
  normalizeKidModeConfig,
  PARENT_MISSION_PRESETS,
} from '../services/kidMode';
import { HerbaAvatar } from '../components/HerbaAvatar';
import { ParentExitGateModal } from '../components/ParentExitGateModal';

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
  maintenanceMode?: MaintenanceModeState;
  onUpdateMaintenanceMode?: (enabled: boolean, message?: string) => Promise<void>;
  onPreview404?: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onUpdateSettings: (patch: Partial<CompanionSettings>) => Promise<void>;
  onChangeVoice?: (voiceName: string) => void;
  onOpenOptionalSignIn: () => void;
  onSignOut: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onClearChatHistory: () => Promise<void> | void;
  onWipeMemories: () => Promise<void>;
  onResetAllData: () => Promise<void>;
  onSpeakPreview?: (text: string, overrideVoiceName?: string) => void;
  onOpenCrisisSupport?: () => void;
  onNavigate?: (page: NavPage) => void;
}

const AVATAR_OPTIONS: Array<{ id: AvatarStyle; label: string }> = [
  { id: 'sivam_rive', label: 'Classic Wavy (Male)' },
  { id: 'sivam_curly', label: 'Curly Hair (Male)' },
  { id: 'sivam_anu', label: 'Monochrome Indian (Female)' },
  { id: 'sivam_lux', label: 'Stylish Portrait (Female)' },
  { id: 'sivam_bob', label: 'Minimal Bob (Female)' },
  { id: 'minimal_boy', label: 'Classic Glasses (Male)' },
  { id: 'handsome_boy', label: 'Friendly Guide (Male)' },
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
  maintenanceMode,
  onUpdateMaintenanceMode,
  onPreview404,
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

  // Admin Access Control state
  const [adminTab, setAdminTab] = useState<'users' | 'keys' | 'maintenance'>('users');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'enabled' | 'disabled' | 'pending'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [userActionError, setUserActionError] = useState<string | null>(null);
  const [maintenanceDraftMsg, setMaintenanceDraftMsg] = useState(
    maintenanceMode?.message ||
      "The page you're looking for doesn't exist or is temporarily unavailable."
  );
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [maintenanceError, setMaintenanceError] = useState<string | null>(null);

  // Admin Activation Code Generator state
  const [codeLabel, setCodeLabel] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [codeMaxUses, setCodeMaxUses] = useState<number>(1);
  const [codeRole, setCodeRole] = useState<'member' | 'admin'>('member');
  const [creatingCode, setCreatingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Reset & Export confirmation state
  const [confirmAction, setConfirmAction] = useState<'chat' | 'memories' | 'all' | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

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
  const selectedVoice = resolveEffectiveVoiceName(
    db.settings.voiceName,
    db.settings.avatarStyle
  );
  const activeUiThemeId: UiThemeId = db.settings.uiTheme || getStoredSivamThemeId();
  const activeUiTheme = getSivamTheme(activeUiThemeId);

  // Kid Mode state & handlers
  const kidMode = normalizeKidModeConfig(db.settings.kidMode);
  const [kidNameDraft, setKidNameDraft] = useState(kidMode.childName);
  const [kidMissionDraft, setKidMissionDraft] = useState(kidMode.parentMission);
  const [kidPinDraft, setKidPinDraft] = useState(kidMode.parentExitPin);
  const [kidSavedNotice, setKidSavedNotice] = useState<string | null>(null);
  const [exitGateOpen, setExitGateOpen] = useState(false);

  const flashKidSaved = (msg: string) => {
    setKidSavedNotice(msg);
    window.setTimeout(() => setKidSavedNotice(null), 2200);
  };

  const updateKidMode = (patch: Partial<typeof kidMode>, notice?: string) => {
    const next = normalizeKidModeConfig({ ...kidMode, ...patch });
    void onUpdateSettings({ kidMode: next });
    if (notice) flashKidSaved(notice);
  };

  const handleToggleKidMaster = () => {
    if (kidMode.enabled && kidMode.requireParentExitGate) {
      setExitGateOpen(true);
      return;
    }
    const nextEnabled = !kidMode.enabled;
    updateKidMode(
      {
        enabled: nextEnabled,
        childName: kidNameDraft.trim(),
        parentMission: kidMissionDraft.trim(),
        missionStatus: kidMissionDraft.trim() ? 'active' : 'idle',
        missionRefusalCount: nextEnabled ? 0 : kidMode.missionRefusalCount,
      },
      nextEnabled ? 'Kid Mode turned on!' : 'Kid Mode turned off.'
    );
  };

  const handleSaveKidProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMission = kidMissionDraft.trim();
    updateKidMode(
      {
        childName: kidNameDraft.trim(),
        parentMission: cleanMission,
        missionStatus: cleanMission ? 'active' : 'idle',
        missionRefusalCount: 0,
      },
      cleanMission ? 'Child profile & parent mission saved!' : 'Child name saved!'
    );
  };

  const handleClearKidMission = () => {
    setKidMissionDraft('');
    updateKidMode(
      { parentMission: '', missionStatus: 'idle', missionRefusalCount: 0 },
      'Parent mission cleared.'
    );
  };

  const handleSelectUiTheme = (themeId: UiThemeId) => {
    applySivamTheme(themeId);
    void onUpdateSettings({ uiTheme: themeId });
  };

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
          ? `Dei ${friendName}, saptingala? Naan Anbu — summave yosichitu irukkama straight-aa matter-ku va, mudichidalam!`
          : `Dei machan, saptingala? Naan Anbu — summave yosichitu irukkama straight-aa matter-ku va, mudichidalam!`
        : convMode === 'ta'
        ? 'ஏய் மச்சி, சாப்பிட்டியா? நான் அன்பு — சும்மா யோசிச்சிட்டு இருக்காம நேரா மேட்டருக்கு வா, முடிச்சுடலாம்!'
        : friendName
        ? `Hey ${friendName}, I'm Anbu — no sugarcoating, no boring speeches. Tell me what you're dodging and let's handle it.`
        : `Hey, I'm Anbu — no sugarcoating, no boring speeches. Tell me what you're dodging and let's handle it.`;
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

  const handleToggleUserRole = async (u: AdminUserRecord) => {
    if (!onUpdateUserAccess) return;
    setUserActionError(null);
    setUpdatingUid(u.uid);
    try {
      await onUpdateUserAccess(u.uid, {
        role: u.role === 'admin' ? 'member' : 'admin',
      });
    } catch (err) {
      setUserActionError(err instanceof Error ? err.message : 'Could not update user role.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleToggleMaintenance = async (nextEnabled: boolean) => {
    if (!onUpdateMaintenanceMode) return;
    setMaintenanceError(null);
    setSavingMaintenance(true);
    try {
      await onUpdateMaintenanceMode(nextEnabled, maintenanceDraftMsg.trim());
    } catch (err) {
      setMaintenanceError(
        err instanceof Error ? err.message : 'Could not update 404 Maintenance Mode.'
      );
    } finally {
      setSavingMaintenance(false);
    }
  };

  const totalUsersCount = adminUsers.length;
  const enabledUsersCount = adminUsers.filter((u) => !u.disabled && u.activated).length;
  const disabledUsersCount = adminUsers.filter((u) => u.disabled).length;
  const pendingUsersCount = adminUsers.filter((u) => !u.disabled && !u.activated).length;

  const filteredAdminUsers = adminUsers.filter((u) => {
    if (userStatusFilter === 'enabled' && (u.disabled || !u.activated)) return false;
    if (userStatusFilter === 'disabled' && !u.disabled) return false;
    if (userStatusFilter === 'pending' && (u.disabled || u.activated)) return false;

    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    const isPrimary = u.email.toLowerCase() === ADMIN_EMAIL;
    const keyText = (u.activationCodeUsed || (isPrimary ? 'BOOTSTRAP' : '')).toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      keyText.includes(q)
    );
  });

  const formatShortDate = (iso?: string): string => {
    if (!iso) return 'Recently';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Recently';
    return d.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric', year: 'numeric' });
  };

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => undefined);
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleExportClick = (kind: 'json' | 'markdown') => {
    try {
      if (kind === 'json') {
        onExportJson();
        setExportNotice('JSON backup downloaded.');
      } else {
        onExportMarkdown();
        setExportNotice('Markdown story downloaded.');
      }
      window.setTimeout(() => setExportNotice(null), 2600);
    } catch {
      setExportNotice('Could not start download. Please try again.');
    }
  };

  const handleConfirmReset = async () => {
    if (!confirmAction || isResetting) return;
    setIsResetting(true);
    setResetError(null);
    setResetNotice(null);
    try {
      if (confirmAction === 'chat') {
        await onClearChatHistory();
        setResetNotice('Chat history cleared from this device and cloud.');
      } else if (confirmAction === 'memories') {
        await onWipeMemories();
        setResetNotice('Saved memories and personal profile cleared.');
      } else if (confirmAction === 'all') {
        await onResetAllData();
        setResetNotice('All personal data wiped — Anbu rebooted as a blank slate.');
      }
      setConfirmAction(null);
      window.setTimeout(() => setResetNotice(null), 3500);
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : 'Something went wrong while clearing data. Please try again.'
      );
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-3xl mx-auto">
      <header>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-sanctuary-deep tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-sanctuary-muted mt-1">
          Tune Anbu’s voice, vibe, check-ins, and account access so it fits your everyday flow.
        </p>
      </header>

      {/* ── 1. LANGUAGE, VOICE & COMPANION ── */}
      <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-bold text-sanctuary-deep">Language &amp; Voice</h2>

        <div className="grid grid-cols-1 md:grid-cols-[164px_1fr] gap-5 items-center">
          {/* Compact Live Companion Avatar Preview */}
          <div className="rounded-2xl bg-gradient-to-b from-sanctuary-deep to-sanctuary-deep-hover p-2.5 flex items-center justify-center h-[174px] overflow-hidden">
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
                  className="block text-xs font-semibold text-sanctuary-muted mb-1"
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
                  className="w-full rounded-2xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2.5 text-sm text-sanctuary-deep cursor-pointer"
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
                  className="block text-xs font-semibold text-sanctuary-muted mb-1"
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
                  onChange={(e) => {
                    const nextStyle = e.target.value as AvatarStyle;
                    const mappedVoice = resolveVoiceForAvatarChange(nextStyle, selectedVoice);
                    void onUpdateSettings({
                      avatarStyle: nextStyle,
                      ...(mappedVoice ? { voiceName: mappedVoice } : {}),
                    });
                  }}
                  className="w-full rounded-2xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2.5 text-sm text-sanctuary-deep cursor-pointer"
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
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="sivam-voice-select"
                  className="block text-xs font-semibold text-sanctuary-muted"
                >
                  Companion Voice
                </label>
                {isRobotAvatar(db.settings.avatarStyle) ? (
                  <span className="text-[11px] font-medium text-sanctuary-pine">
                    Robot voice
                  </span>
                ) : isFemaleAvatar(db.settings.avatarStyle) ? (
                  <span className="text-[11px] font-medium text-sanctuary-pine">
                    Female voices
                  </span>
                ) : isMaleAvatar(db.settings.avatarStyle) ? (
                  <span className="text-[11px] font-medium text-sanctuary-pine">
                    Male voices
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Volume2 className="w-4 h-4 text-sanctuary-pine absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className="w-full rounded-2xl border border-sanctuary-mist bg-sanctuary-paper pl-9 pr-3.5 py-2.5 text-sm text-sanctuary-deep cursor-pointer"
                  >
                    {getVoiceOptionsForAvatar(db.settings.avatarStyle).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.tagline}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleTestVoice}
                  className="inline-flex items-center gap-1.5 min-h-[42px] rounded-2xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Play className="w-3.5 h-3.5 text-sanctuary-pine" />
                  <span>Test</span>
                </button>
              </div>
            </div>

            {/* Display Name & Spoken Voice Replies */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <form onSubmit={handleSaveName}>
                <label
                  htmlFor="sivam-display-name"
                  className="block text-xs font-semibold text-sanctuary-muted mb-1"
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
                    className="flex-1 min-w-0 rounded-2xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2 text-sm text-sanctuary-deep"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    {savedName ? <Check className="w-3.5 h-3.5" /> : 'Save'}
                  </button>
                </div>
              </form>

              <label className="flex items-center gap-3 rounded-2xl border border-sanctuary-divider bg-sanctuary-paper/60 px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={db.settings.speakResponses}
                  onChange={(e) =>
                    onUpdateSettings({ speakResponses: e.target.checked })
                  }
                  className="h-4 w-4 accent-sanctuary-pine shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-sanctuary-deep">Spoken Voice Replies</p>
                  <p className="text-[11px] text-sanctuary-subtle truncate">
                    Read replies aloud with lip-sync
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Cross-Device Mic Input Mode */}
        <div className="pt-4 border-t border-sanctuary-divider flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-sanctuary-deep flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-sanctuary-pine" />
              <span>Mic Input Mode</span>
            </p>
            <p className="text-xs text-sanctuary-subtle mt-0.5">
              Auto automatically uses the primary loudspeaker on iPhone &amp; Android phones. Use TV-Safe on Smart TV browsers if needed.
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label="Mic Input Mode"
            className="inline-flex rounded-2xl border border-sanctuary-mist bg-sanctuary-paper p-1 shrink-0 self-start sm:self-auto"
          >
            <button
              type="button"
              role="radio"
              aria-checked={micInputMode === 'auto'}
              onClick={() => void onUpdateSettings({ micInputMode: 'auto' })}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                micInputMode === 'auto'
                  ? 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                  : 'text-sanctuary-muted hover:text-sanctuary-deep'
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
                  ? 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                  : 'text-sanctuary-muted hover:text-sanctuary-deep'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>TV-Safe Mic Mode</span>
            </button>
          </div>
        </div>
      </section>

      {/* ── 2. UI THEME PALETTE SELECTOR (DEFAULT + 9 EXTRA THEMES) ── */}
      <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-sanctuary-deep flex items-center gap-2">
              <Palette className="w-4 h-4 text-sanctuary-pine" />
              <span>UI Theme</span>
            </h2>
            <p className="text-xs text-sanctuary-muted mt-0.5">
              Active: <span className="font-semibold text-sanctuary-deep">{activeUiTheme.name}</span> · Choose Coastal Calm or any of the 9 custom color palettes.
            </p>
          </div>
          {activeUiThemeId !== DEFAULT_UI_THEME_ID && (
            <button
              type="button"
              onClick={() => handleSelectUiTheme(DEFAULT_UI_THEME_ID)}
              className="rounded-xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep px-3 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              Reset to Default
            </button>
          )}
        </div>

        <div
          role="radiogroup"
          aria-label="UI Theme"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3"
        >
          {SIVAM_THEMES.map((theme) => {
            const selected = activeUiThemeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => handleSelectUiTheme(theme.id)}
                className={`group text-left rounded-2xl p-2 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sanctuary-deep ${
                  selected
                    ? 'bg-sanctuary-tint ring-2 ring-sanctuary-deep shadow-sm'
                    : 'bg-sanctuary-paper/70 hover:bg-sanctuary-tint/70 border border-sanctuary-border'
                }`}
              >
                {/* 4-Band Color Swatch Card */}
                <div className="rounded-xl overflow-hidden shadow-xs border border-black/8">
                  <div className="flex flex-col">
                    {theme.swatches.map((hex, idx) => (
                      <span
                        key={`${theme.id}-${idx}`}
                        className="block h-3.5 w-full"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {/* Bottom Gradient Pill Bar */}
                  <div className="bg-white/95 px-2.5 py-2 flex items-center justify-center">
                    <span
                      className="block h-3.5 w-full max-w-[74%] rounded-full shadow-inner border border-black/5"
                      style={{ background: theme.pillGradient }}
                    />
                  </div>
                </div>

                <div className="mt-2 px-0.5 flex items-center justify-between gap-1">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-sanctuary-deep truncate">
                      {theme.name}
                    </p>
                    <p className="text-[10px] text-sanctuary-subtle truncate">
                      {theme.isDefault ? 'Default' : theme.tagline}
                    </p>
                  </div>
                  {selected && (
                    <span className="h-5 w-5 rounded-full bg-sanctuary-deep text-sanctuary-light flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── 3. TONE BALANCE (4-OPTION STYLE SELECTOR) ── */}
      <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-sanctuary-deep">Tone Balance</h2>
            <p className="text-xs text-sanctuary-muted mt-0.5">
              Pick Anbu’s everyday energy — it naturally adapts to your mood.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePreviewTone}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep px-3 py-2 text-xs font-semibold cursor-pointer shrink-0"
          >
            <Play className="w-3.5 h-3.5 text-sanctuary-pine" />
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
                    ? 'border-sanctuary-deep bg-sanctuary-tint'
                    : 'border-sanctuary-border bg-sanctuary-paper/50 hover:bg-sanctuary-paper'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-sanctuary-deep">{preset.label}</span>
                  {selected && <Check className="w-4 h-4 text-sanctuary-pine" />}
                </div>
                <p className="text-xs text-sanctuary-muted mt-1 leading-relaxed">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        {previewText && (
          <p className="text-sm text-sanctuary-deep bg-sanctuary-paper rounded-2xl px-4 py-3 leading-relaxed">
            “{previewText}”
          </p>
        )}
      </section>

      {/* ── 3B. KID MODE (PLAYFUL CHILD COMPANION + PARENT MISSION HELPER) ── */}
      <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 transition ${
                kidMode.enabled
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-sanctuary-paper text-sanctuary-pine'
              }`}
            >
              <Smile className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-sanctuary-deep">Kid Mode</h2>
                <span className="text-xs font-semibold text-sanctuary-muted">
                  · {kidMode.enabled ? 'Active' : 'Off'}
                </span>
              </div>
              <p className="text-xs text-sanctuary-muted mt-0.5 leading-relaxed">
                Transforms Anbu into a playful, patient kid companion with Tamil &amp; English rhymes, interactive stories, snappy voice replies, and kid-safe guardrails.
              </p>
            </div>
          </div>

          {/* Master Toggle Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={kidMode.enabled}
            aria-label={kidMode.enabled ? 'Turn off Kid Mode' : 'Turn on Kid Mode'}
            onClick={handleToggleKidMaster}
            className={`inline-flex items-center gap-2.5 self-start sm:self-auto min-h-[44px] rounded-2xl px-4 py-2 text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap ${
              kidMode.enabled
                ? 'bg-sanctuary-deep text-sanctuary-light border-sanctuary-deep shadow-xs'
                : 'bg-sanctuary-paper text-sanctuary-deep border-sanctuary-mist hover:bg-sanctuary-tint'
            }`}
          >
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                kidMode.enabled ? 'bg-amber-300' : 'bg-sanctuary-mist/70'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-sanctuary-deep transition-transform ${
                  kidMode.enabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </span>
            <span>{kidMode.enabled ? 'Kid Mode On' : 'Turn On Kid Mode'}</span>
          </button>
        </div>

        {/* Child Name & Parent Quick-Mission Form */}
        <form onSubmit={handleSaveKidProfile} className="space-y-4 pt-3 border-t border-sanctuary-divider">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="kid-mode-child-name"
                className="block text-xs font-semibold text-sanctuary-deep"
              >
                Child’s Name (Optional)
              </label>
              <input
                id="kid-mode-child-name"
                type="text"
                maxLength={40}
                value={kidNameDraft}
                onChange={(e) => setKidNameDraft(e.target.value)}
                onBlur={() => {
                  if (kidNameDraft.trim() !== kidMode.childName) {
                    updateKidMode({ childName: kidNameDraft.trim() });
                  }
                }}
                placeholder="e.g., Moni"
                className="w-full min-h-[42px] rounded-2xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2 text-sm text-sanctuary-deep placeholder:text-sanctuary-subtle focus:outline-none focus:border-sanctuary-deep"
              />
              <p className="text-[11px] text-sanctuary-subtle">
                Anbu greets and encourages your child warmly by name.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="kid-mode-parent-mission"
                  className="block text-xs font-semibold text-sanctuary-deep"
                >
                  Parent Quick-Mission Helper (Optional)
                </label>
                {kidMode.parentMission && (
                  <button
                    type="button"
                    onClick={handleClearKidMission}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sanctuary-muted hover:text-sanctuary-deep cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
              <input
                id="kid-mode-parent-mission"
                type="text"
                maxLength={180}
                value={kidMissionDraft}
                onChange={(e) => setKidMissionDraft(e.target.value)}
                placeholder={`e.g., Convince ${kidNameDraft.trim() || 'Moni'} to get a haircut`}
                className="w-full min-h-[42px] rounded-2xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2 text-sm text-sanctuary-deep placeholder:text-sanctuary-subtle focus:outline-none focus:border-sanctuary-deep"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <p className="text-[11px] text-sanctuary-subtle">
                  Gentle Trust Rule: try playfully 2 or 3 times max — never force your child.
                </p>
                <div className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-border bg-sanctuary-paper p-0.5">
                  {([2, 3] as const).map((tries) => {
                    const activeTries = (kidMode.missionMaxTries === 2 ? 2 : 3) === tries;
                    return (
                      <button
                        key={tries}
                        type="button"
                        onClick={() =>
                          updateKidMode(
                            { missionMaxTries: tries },
                            `Gentle limit set to ${tries} tries`
                          )
                        }
                        className={`min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                          activeTries
                            ? 'bg-sanctuary-deep text-sanctuary-light'
                            : 'text-sanctuary-muted hover:text-sanctuary-deep'
                        }`}
                      >
                        {tries} tries max
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Quick-tap Parent Mission Suggestions */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-sanctuary-muted">
              Quick mission ideas
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {PARENT_MISSION_PRESETS.map((preset) => {
                const missionText = preset.template(kidNameDraft.trim() || 'Moni');
                const isSelected = kidMissionDraft.trim().toLowerCase() === missionText.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setKidMissionDraft(missionText);
                      updateKidMode(
                        {
                          childName: kidNameDraft.trim(),
                          parentMission: missionText,
                          missionStatus: 'active',
                          missionRefusalCount: 0,
                        },
                        `Mission set: ${preset.shortLabel}`
                      );
                    }}
                    className={`min-h-[34px] rounded-xl px-3 py-1.5 text-xs font-medium border transition cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-sanctuary-deep text-sanctuary-light border-sanctuary-deep'
                        : 'bg-sanctuary-paper text-sanctuary-deep border-sanctuary-border hover:bg-sanctuary-tint'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Mission Status + Save Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-sanctuary-muted flex items-center gap-2 min-w-0">
              {kidMode.parentMission && kidMode.missionStatus === 'active' ? (
                <span className="inline-flex items-center gap-1.5 text-sanctuary-deep font-medium">
                  <Sparkles className="w-3.5 h-3.5 text-sanctuary-pine shrink-0" />
                  <span className="truncate">
                    Active mission · Gentle tries left:{' '}
                    {Math.max(
                      0,
                      (kidMode.missionMaxTries === 2 ? 2 : 3) - kidMode.missionRefusalCount
                    )}
                    /{kidMode.missionMaxTries === 2 ? 2 : 3}
                  </span>
                </span>
              ) : kidMode.missionStatus === 'deferred' ? (
                <span className="text-sanctuary-muted">
                  Previous mission paused kindly without forcing so trust stays strong.
                </span>
              ) : kidMode.missionStatus === 'resolved' ? (
                <span className="text-sanctuary-pine font-medium">
                  Last mission completed happily!
                </span>
              ) : (
                <span>No active parent mission set.</span>
              )}
              {kidSavedNotice && (
                <span className="text-sanctuary-pine font-semibold">· {kidSavedNotice}</span>
              )}
            </div>

            <button
              type="submit"
              className="min-h-[40px] rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              Save Kid Setup
            </button>
          </div>
        </form>

        {/* Kid-Safe Guardrails & Parent Exit Lock */}
        <div className="pt-4 border-t border-sanctuary-divider space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={kidMode.requireParentExitGate}
                onChange={(e) =>
                  updateKidMode({ requireParentExitGate: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-sanctuary-pine shrink-0"
              />
              <div>
                <p className="text-sm font-semibold text-sanctuary-deep flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-sanctuary-pine" />
                  <span>Parent Exit Lock</span>
                </p>
                <p className="text-xs text-sanctuary-subtle mt-0.5">
                  Requires a quick 2-step parent check (or your optional 4-digit PIN) to leave Kid Mode. Adult productivity nudges and crisis/adult disclaimers are automatically paused while Kid Mode is active.
                </p>
              </div>
            </label>

            {kidMode.requireParentExitGate && (
              <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                <label
                  htmlFor="kid-mode-exit-pin"
                  className="text-xs font-medium text-sanctuary-muted whitespace-nowrap"
                >
                  4-digit PIN (optional)
                </label>
                <input
                  id="kid-mode-exit-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={kidPinDraft}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
                    setKidPinDraft(digits);
                    if (digits.length === 0 || digits.length === 4) {
                      updateKidMode(
                        { parentExitPin: digits },
                        digits.length === 4 ? 'Parent PIN saved' : 'Using 2-step parent check'
                      );
                    }
                  }}
                  placeholder="••••"
                  className="w-24 min-h-[38px] rounded-xl border border-sanctuary-mist bg-sanctuary-paper px-3 py-1.5 text-xs font-semibold text-sanctuary-deep tracking-widest text-center focus:outline-none focus:border-sanctuary-deep"
                />
              </div>
            )}
          </div>
        </div>

        <ParentExitGateModal
          open={exitGateOpen}
          childName={kidMode.childName}
          parentExitPin={kidMode.parentExitPin}
          onConfirmExit={() => {
            setExitGateOpen(false);
            updateKidMode({ enabled: false }, 'Returned to standard mode.');
          }}
          onCancel={() => setExitGateOpen(false)}
        />
      </section>

      {/* ── 4. CHECK-IN NUDGES & QUIET MODE ── */}
      <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-sanctuary-deep">Check-In Nudges</h2>
            <p className="text-xs text-sanctuary-muted mt-0.5">
              Friendly pings to start and wrap up your day — pause anytime with Quiet Mode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => updateSchedule({ pausedAll: !schedule.pausedAll })}
            className={`inline-flex items-center gap-2 self-start sm:self-auto min-h-[40px] rounded-2xl px-4 py-2 text-xs font-semibold border transition cursor-pointer ${
              schedule.pausedAll
                ? 'bg-sanctuary-amber text-white border-sanctuary-amber'
                : 'bg-sanctuary-paper text-sanctuary-deep border-sanctuary-mist hover:bg-sanctuary-tint'
            }`}
          >
            <BellOff className="w-3.5 h-3.5" />
            <span>{schedule.pausedAll ? 'Quiet Mode On' : 'Quiet Mode Off'}</span>
          </button>
        </div>

        <div
          className={`divide-y divide-sanctuary-divider ${
            schedule.pausedAll ? 'opacity-45 pointer-events-none' : ''
          }`}
        >
          <div className="py-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={schedule.morningEnabled}
                onChange={(e) => updateSchedule({ morningEnabled: e.target.checked })}
                className="h-4 w-4 accent-sanctuary-pine"
              />
              <div>
                <p className="text-sm font-semibold text-sanctuary-deep">Morning Kickoff</p>
                <p className="text-xs text-sanctuary-subtle">
                  Quick hello to pick 1–2 easy wins for the day
                </p>
              </div>
            </label>
            <input
              type="time"
              value={schedule.morningTime}
              onChange={(e) => updateSchedule({ morningTime: e.target.value })}
              className="rounded-xl border border-sanctuary-mist bg-sanctuary-paper px-3 py-1.5 text-xs font-semibold text-sanctuary-deep"
            />
          </div>

          <div className="py-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={schedule.eveningEnabled}
                onChange={(e) => updateSchedule({ eveningEnabled: e.target.checked })}
                className="h-4 w-4 accent-sanctuary-pine"
              />
              <div>
                <p className="text-sm font-semibold text-sanctuary-deep">Evening Wrap-Up</p>
                <p className="text-xs text-sanctuary-subtle">
                  Capture today’s highlight and leave anything unfinished for tomorrow
                </p>
              </div>
            </label>
            <input
              type="time"
              value={schedule.eveningTime}
              onChange={(e) => updateSchedule({ eveningTime: e.target.value })}
              className="rounded-xl border border-sanctuary-mist bg-sanctuary-paper px-3 py-1.5 text-xs font-semibold text-sanctuary-deep"
            />
          </div>
        </div>
      </section>

      {/* ── 4. ADMIN ACCESS CONTROL (VISIBLE ONLY TO ADMIN) ── */}
      {isAdmin && (
        <section className="rounded-3xl bg-white border border-sanctuary-mist p-5 sm:p-6 space-y-5">
          {/* Header Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-sanctuary-divider">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-sanctuary-deep text-sanctuary-light flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-sanctuary-deep tracking-tight">
                  Admin Access Control
                </h2>
                <p className="text-xs text-sanctuary-muted mt-0.5">
                  View all Anbe users, enable or disable access instantly, manage roles, and control activation keys.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start md:self-auto shrink-0 flex-wrap">
              <div className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border p-1 inline-flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setAdminTab('users')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    adminTab === 'users'
                      ? 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                      : 'text-sanctuary-muted hover:text-sanctuary-deep'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>All Users ({totalUsersCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('keys')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    adminTab === 'keys'
                      ? 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                      : 'text-sanctuary-muted hover:text-sanctuary-deep'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Activation Keys ({3 + activationCodes.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('maintenance')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    adminTab === 'maintenance'
                      ? maintenanceMode?.enabled
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                      : maintenanceMode?.enabled
                      ? 'text-rose-700 hover:bg-rose-50'
                      : 'text-sanctuary-muted hover:text-sanctuary-deep'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>404 Mode</span>
                  {maintenanceMode?.enabled && (
                    <span className="h-2 w-2 rounded-full bg-rose-300 animate-pulse" aria-hidden="true" />
                  )}
                </button>
              </div>

              {adminTab !== 'maintenance' && (adminTab === 'users' ? onRefreshUsers : onRefreshActivationCodes) && (
                <button
                  type="button"
                  onClick={() => {
                    if (adminTab === 'users') {
                      void onRefreshUsers?.();
                    } else {
                      void onRefreshActivationCodes?.();
                    }
                  }}
                  disabled={adminTab === 'users' ? usersLoading : codesLoading}
                  title="Refresh"
                  aria-label="Refresh admin data"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      (adminTab === 'users' ? usersLoading : codesLoading) ? 'animate-spin' : ''
                    }`}
                  />
                </button>
              )}
            </div>
          </div>

          {adminTab === 'users' ? (
            <div className="space-y-4">
              {/* 4 KPI Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setUserStatusFilter('all')}
                  className={`text-left rounded-2xl border px-4 py-3 transition cursor-pointer bg-sanctuary-paper/80 border-sanctuary-border hover:border-sanctuary-mist ${
                    userStatusFilter === 'all' ? 'ring-2 ring-sanctuary-pine/30' : ''
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-muted">
                    Total Users
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums text-sanctuary-deep mt-1">
                    {totalUsersCount}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setUserStatusFilter('enabled')}
                  className={`text-left rounded-2xl border px-4 py-3 transition cursor-pointer bg-emerald-50/70 border-emerald-200 hover:border-emerald-300 ${
                    userStatusFilter === 'enabled' ? 'ring-2 ring-emerald-500/30' : ''
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Enabled
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums text-emerald-900 mt-1">
                    {enabledUsersCount}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setUserStatusFilter('disabled')}
                  className={`text-left rounded-2xl border px-4 py-3 transition cursor-pointer bg-rose-50/70 border-rose-200 hover:border-rose-300 ${
                    userStatusFilter === 'disabled' ? 'ring-2 ring-rose-500/30' : ''
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                    Disabled
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums text-rose-900 mt-1">
                    {disabledUsersCount}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setUserStatusFilter('pending')}
                  className={`text-left rounded-2xl border px-4 py-3 transition cursor-pointer bg-amber-50/70 border-amber-200 hover:border-amber-300 ${
                    userStatusFilter === 'pending' ? 'ring-2 ring-amber-500/30' : ''
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                    Pending
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums text-amber-900 mt-1">
                    {pendingUsersCount}
                  </p>
                </button>
              </div>

              {userActionError && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs text-rose-800">
                  {userActionError}
                </div>
              )}

              {/* Search + Segmented Status Filter */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-sanctuary-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by name, email, or key..."
                    className="w-full rounded-2xl border border-sanctuary-border bg-sanctuary-paper pl-10 pr-3.5 py-2.5 text-xs text-sanctuary-deep placeholder:text-sanctuary-subtle"
                  />
                </div>

                <div className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border p-1 flex items-center gap-1 overflow-x-auto shrink-0">
                  {(
                    [
                      { id: 'all', label: `All (${totalUsersCount})` },
                      { id: 'enabled', label: `Enabled (${enabledUsersCount})` },
                      { id: 'disabled', label: `Disabled (${disabledUsersCount})` },
                      { id: 'pending', label: `Pending (${pendingUsersCount})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setUserStatusFilter(opt.id)}
                      className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                        userStatusFilter === opt.id
                          ? 'bg-sanctuary-deep text-sanctuary-light'
                          : 'text-sanctuary-muted hover:text-sanctuary-deep'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* User Cards List */}
              {filteredAdminUsers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-sanctuary-border bg-sanctuary-paper/60 px-4 py-6 text-center text-xs text-sanctuary-subtle">
                  {usersLoading ? 'Loading users...' : 'No users match this filter.'}
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {filteredAdminUsers.map((u) => {
                    const isSelf = u.uid === currentUid;
                    const isPrimaryAdmin = u.email.toLowerCase() === ADMIN_EMAIL;
                    const canModify = !isSelf && !isPrimaryAdmin;
                    const busyRow = updatingUid === u.uid;
                    const keyLabel =
                      u.activationCodeUsed || (isPrimaryAdmin ? 'BOOTSTRAP' : 'NONE');
                    const isAccessRequest =
                      !u.disabled &&
                      !u.activated &&
                      u.activationCodeUsed === REQUEST_ACCESS_ACTIVATION_CODE;
                    const statusBadge = u.disabled
                      ? { label: 'Disabled', cls: 'bg-rose-100 text-rose-700' }
                      : u.activated
                      ? { label: 'Enabled', cls: 'bg-emerald-100 text-emerald-700' }
                      : isAccessRequest
                      ? { label: 'Access Requested', cls: 'bg-amber-100 text-amber-900' }
                      : { label: 'Pending', cls: 'bg-amber-100 text-amber-800' };

                    return (
                      <li
                        key={u.uid}
                        className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                          u.disabled
                            ? 'bg-rose-50/50 border-rose-200'
                            : 'bg-white border-sanctuary-border hover:border-sanctuary-mist'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-sanctuary-deep truncate">
                              {u.name}
                            </span>
                            {isSelf && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-sanctuary-tint text-sanctuary-pine">
                                You
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                                u.role === 'admin'
                                  ? 'bg-sanctuary-deep text-sanctuary-light'
                                  : 'bg-sanctuary-paper border border-sanctuary-border text-sanctuary-muted'
                              }`}
                            >
                              {u.role === 'admin' ? 'Admin' : 'User'}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                          </div>
                          <p className="text-xs text-sanctuary-muted mt-1 flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{u.email}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Key:{' '}
                              <span className="font-mono font-semibold text-sanctuary-deep">
                                {keyLabel}
                              </span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {u.activated && !u.disabled ? 'Active since' : 'Joined'}{' '}
                              {formatShortDate(u.createdAt || u.updatedAt)}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap sm:shrink-0">
                          {canModify ? (
                            <>
                              <button
                                type="button"
                                disabled={busyRow}
                                onClick={() => void handleToggleUserRole(u)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint px-3 py-1.5 text-xs font-semibold text-sanctuary-deep transition cursor-pointer disabled:opacity-50"
                              >
                                <Crown className="w-3.5 h-3.5 text-sanctuary-pine" />
                                <span>
                                  {u.role === 'admin' ? 'Remove Admin' : 'Make Admin'}
                                </span>
                              </button>

                              {!u.activated && !u.disabled && (
                                <button
                                  type="button"
                                  disabled={busyRow}
                                  onClick={() => void handleApprovePendingUser(u)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>{isAccessRequest ? 'Approve Access' : 'Activate'}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={busyRow}
                                onClick={() => void handleToggleUserDisabled(u)}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition cursor-pointer disabled:opacity-50 ${
                                  u.disabled
                                    ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
                                    : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                                }`}
                              >
                                {u.disabled ? (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>{busyRow ? '...' : 'Enable Access'}</span>
                                  </>
                                ) : (
                                  <>
                                    <UserX className="w-3.5 h-3.5" />
                                    <span>{busyRow ? '...' : 'Disable Access'}</span>
                                  </>
                                )}
                              </button>
                            </>
                          ) : (
                            <span className="text-xs font-semibold text-sanctuary-subtle px-2">
                              {isPrimaryAdmin ? 'Primary Admin' : 'You'}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : adminTab === 'keys' ? (
            <div className="space-y-4">
              {/* Standard Built-in 6-Digit Keys */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-sanctuary-tint border border-sanctuary-mist px-4 py-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-pine">
                      Admin 6-Digit Key
                    </p>
                    <p className="font-mono text-base font-extrabold tracking-widest text-sanctuary-deep mt-0.5">
                      {ADMIN_ACTIVATION_CODE}
                    </p>
                    <p className="text-[11px] text-sanctuary-muted mt-0.5">Instant admin access</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(ADMIN_ACTIVATION_CODE)}
                    className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-mist bg-white hover:bg-sanctuary-paper px-2.5 py-1.5 text-xs font-semibold text-sanctuary-deep cursor-pointer shrink-0"
                  >
                    {copiedCode === ADMIN_ACTIVATION_CODE ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-sanctuary-pine" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 px-4 py-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      User Access Key
                    </p>
                    <p className="font-mono text-base font-extrabold tracking-widest text-sanctuary-deep mt-0.5">
                      {USER_ACTIVATION_CODE}
                    </p>
                    <p className="text-[11px] text-emerald-800/80 mt-0.5">Instant full Anbu access</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(USER_ACTIVATION_CODE)}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-sanctuary-deep cursor-pointer shrink-0"
                  >
                    {copiedCode === USER_ACTIVATION_CODE ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-2xl bg-amber-50/70 border border-amber-200 px-4 py-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      Request Access Key
                    </p>
                    <p className="font-mono text-base font-extrabold tracking-widest text-sanctuary-deep mt-0.5">
                      {REQUEST_ACCESS_ACTIVATION_CODE}
                    </p>
                    <p className="text-[11px] text-amber-900/80 mt-0.5">Portal preview · needs approval</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(REQUEST_ACCESS_ACTIVATION_CODE)}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-white hover:bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-sanctuary-deep cursor-pointer shrink-0"
                  >
                    {copiedCode === REQUEST_ACCESS_ACTIVATION_CODE ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-amber-700" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {codeError && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs text-rose-800">
                  {codeError}
                </div>
              )}

              {/* Create Custom Activation Key Form */}
              <form
                onSubmit={handleGenerateCode}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-2xl bg-sanctuary-paper border border-sanctuary-border p-3.5"
              >
                <div className="sm:col-span-3">
                  <label
                    htmlFor="admin-code-label"
                    className="block text-[11px] font-semibold text-sanctuary-muted mb-1"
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
                    className="w-full rounded-xl border border-sanctuary-mist bg-white px-3 py-2 text-xs text-sanctuary-deep"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="admin-custom-code"
                    className="block text-[11px] font-semibold text-sanctuary-muted mb-1"
                  >
                    Custom Key
                  </label>
                  <input
                    id="admin-custom-code"
                    type="text"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                    placeholder="Auto-generate"
                    maxLength={32}
                    className="w-full rounded-xl border border-sanctuary-mist bg-white px-3 py-2 text-xs font-mono uppercase text-sanctuary-deep placeholder:font-sans placeholder:normal-case"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="admin-code-role"
                    className="block text-[11px] font-semibold text-sanctuary-muted mb-1"
                  >
                    Role
                  </label>
                  <select
                    id="admin-code-role"
                    value={codeRole}
                    onChange={(e) => setCodeRole(e.target.value === 'admin' ? 'admin' : 'member')}
                    className="w-full rounded-xl border border-sanctuary-mist bg-white px-2.5 py-2 text-xs font-semibold text-sanctuary-deep cursor-pointer"
                  >
                    <option value="member">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="admin-code-uses"
                    className="block text-[11px] font-semibold text-sanctuary-muted mb-1"
                  >
                    Max Uses
                  </label>
                  <select
                    id="admin-code-uses"
                    value={codeMaxUses}
                    onChange={(e) => setCodeMaxUses(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-sanctuary-mist bg-white px-2.5 py-2 text-xs font-semibold text-sanctuary-deep cursor-pointer"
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
                    className="w-full min-h-[34px] inline-flex items-center justify-center gap-1 rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{creatingCode ? '...' : 'Create'}</span>
                  </button>
                </div>
              </form>

              {/* Custom Keys List */}
              {activationCodes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-sanctuary-border bg-sanctuary-paper/60 px-4 py-5 text-center text-xs text-sanctuary-subtle">
                  {codesLoading
                    ? 'Loading activation keys...'
                    : 'No custom activation keys created yet. Use the form above to generate one.'}
                </div>
              ) : (
                <ul className="space-y-2.5">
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
                        className="rounded-2xl border border-sanctuary-border bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-xs sm:text-sm font-bold text-sanctuary-deep tracking-wider">
                              {item.code}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                                item.grantsRole === 'admin'
                                  ? 'bg-sanctuary-deep text-sanctuary-light'
                                  : 'bg-sanctuary-paper border border-sanctuary-border text-sanctuary-muted'
                              }`}
                            >
                              {item.grantsRole === 'admin' ? 'Admin' : 'User'}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                                !item.active
                                  ? 'bg-amber-100 text-amber-800'
                                  : exhausted
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          <p className="text-xs text-sanctuary-muted mt-1">
                            {item.label || 'Member Invite'} ·{' '}
                            <span className="font-semibold tabular-nums text-sanctuary-deep">
                              {item.usedCount} / {item.maxUses}
                            </span>{' '}
                            used
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyCode(item.code)}
                            className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint px-2.5 py-1.5 text-xs font-semibold text-sanctuary-deep cursor-pointer"
                            title="Copy activation key"
                          >
                            {copiedCode === item.code ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-sanctuary-pine" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {onToggleActivationCode && (
                            <button
                              type="button"
                              onClick={() => void onToggleActivationCode(item.code, !item.active)}
                              className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-border bg-white hover:bg-sanctuary-paper px-2.5 py-1.5 text-xs font-semibold text-sanctuary-muted cursor-pointer"
                              title={item.active ? 'Pause key' : 'Enable key'}
                            >
                              {item.active ? (
                                <PauseCircle className="w-3.5 h-3.5" />
                              ) : (
                                <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                              <span>{item.active ? 'Pause' : 'Enable'}</span>
                            </button>
                          )}

                          {onDeleteActivationCode && (
                            <button
                              type="button"
                              onClick={() => void onDeleteActivationCode(item.code)}
                              aria-label={`Delete key ${item.code}`}
                              className="p-1.5 rounded-xl text-sanctuary-subtle hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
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
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live 404 Maintenance Mode Status Card */}
              <div
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  maintenanceMode?.enabled
                    ? 'bg-rose-50/70 border-rose-200'
                    : 'bg-emerald-50/60 border-emerald-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg ${
                        maintenanceMode?.enabled
                          ? 'bg-rose-600 text-white'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {maintenanceMode?.enabled ? '404 Screen Live' : 'Normal Mode'}
                    </span>
                    <span className="text-sm font-bold text-sanctuary-deep">
                      Development 404 Lock
                    </span>
                  </div>
                  <p className="text-xs text-sanctuary-muted leading-relaxed">
                    {maintenanceMode?.enabled
                      ? 'All regular users immediately see a full-screen 404 Page Not Found screen. Admins continue using the app normally.'
                      : 'Turn this on anytime you are doing development or updates. Regular users will instantly see a 404 screen while Admins keep full access.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingMaintenance}
                  onClick={() => void handleToggleMaintenance(!maintenanceMode?.enabled)}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold shrink-0 transition cursor-pointer disabled:opacity-50 ${
                    maintenanceMode?.enabled
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-rose-600 hover:bg-rose-700 text-white'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>
                    {savingMaintenance
                      ? 'Updating...'
                      : maintenanceMode?.enabled
                      ? 'Disable 404 & Restore App'
                      : 'Enable 404 for Users'}
                  </span>
                </button>
              </div>

              {maintenanceError && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800 leading-relaxed">
                  {maintenanceError}
                </div>
              )}

              {/* Custom 404 Message Editor */}
              <div className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border p-4 space-y-3">
                <div>
                  <label
                    htmlFor="admin-404-message"
                    className="block text-xs font-semibold text-sanctuary-deep mb-1"
                  >
                    404 Screen Message
                  </label>
                  <input
                    id="admin-404-message"
                    type="text"
                    maxLength={240}
                    value={maintenanceDraftMsg}
                    onChange={(e) => setMaintenanceDraftMsg(e.target.value)}
                    placeholder="The page you're looking for doesn't exist or is temporarily unavailable."
                    className="w-full rounded-xl border border-sanctuary-mist bg-white px-3.5 py-2 text-xs text-sanctuary-deep"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingMaintenance}
                      onClick={() =>
                        void handleToggleMaintenance(Boolean(maintenanceMode?.enabled))
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-mist bg-white hover:bg-sanctuary-tint px-3 py-1.5 text-xs font-semibold text-sanctuary-deep cursor-pointer disabled:opacity-50"
                    >
                      Save Message
                    </button>
                    {onPreview404 && (
                      <button
                        type="button"
                        onClick={onPreview404}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-border bg-white hover:bg-sanctuary-tint px-3 py-1.5 text-xs font-semibold text-sanctuary-muted hover:text-sanctuary-deep cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview 404 Screen</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-sanctuary-subtle">
                    Updates all signed-in users instantly in real time.
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── 5. SAFETY, ACCOUNT & PRIVACY ── */}
      <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-sanctuary-deep">Safety &amp; Privacy</h2>
          {onOpenCrisisSupport && (
            <button
              type="button"
              onClick={onOpenCrisisSupport}
              className="text-xs font-semibold text-sanctuary-amber-dark hover:underline cursor-pointer"
            >
              Open 24/7 Support Card
            </button>
          )}
        </div>

        {/* Non-Medical Companion Notice */}
        <div className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border px-4 py-3 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-sanctuary-amber shrink-0 mt-0.5" />
          <p className="text-xs text-sanctuary-muted leading-relaxed">
            <strong className="font-semibold text-sanctuary-deep">Companion Notice:</strong> Anbe — SIVAM is an AI companion for everyday motivation, reflection, and daily rhythm — not a licensed therapist, doctor, or emergency service.
          </p>
        </div>

        {/* Trusted Contact */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold text-sanctuary-deep">Trusted Contact</p>
            <p className="text-xs text-sanctuary-subtle">
              Shown immediately with a quick call button if a crisis check-in is ever triggered.
            </p>
          </div>

          {trustedContacts.length > 0 && (
            <ul className="divide-y divide-sanctuary-divider">
              {trustedContacts.map((c) => (
                <li key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-sanctuary-deep">{c.name}</p>
                    <a
                      href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}
                      className="text-xs text-sanctuary-pine font-medium hover:underline tabular-nums"
                    >
                      {c.phone}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveContact(c.id)}
                    aria-label="Remove trusted contact"
                    className="p-1.5 text-sanctuary-subtle hover:text-sanctuary-amber-dark cursor-pointer"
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
                className="sm:col-span-5 rounded-2xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2 text-xs text-sanctuary-deep"
              />
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Phone number"
                className="sm:col-span-5 rounded-2xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2 text-xs text-sanctuary-deep"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-2xl bg-sanctuary-deep text-sanctuary-light text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          )}
        </div>

        {/* Account & Access */}
        <div className="pt-4 border-t border-sanctuary-divider flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-sanctuary-deep flex items-center gap-1.5">
              {isAdmin ? (
                <ShieldCheck className="w-4 h-4 text-sanctuary-pine" />
              ) : (
                <KeyRound className="w-4 h-4 text-sanctuary-pine" />
              )}
              <span>Account &amp; Cloud Sync</span>
              {isSignedIn && (
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    isAdmin
                      ? 'bg-sanctuary-tint text-sanctuary-deep border-sanctuary-border'
                      : db.profile.activated
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {isAdmin ? 'Admin' : db.profile.activated ? 'Activated' : 'Activation Pending'}
                </span>
              )}
            </p>
            <p className="text-xs text-sanctuary-subtle mt-0.5">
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint px-3.5 py-2 text-xs font-semibold text-sanctuary-deep cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-sanctuary-pine" />
              <span>Log In</span>
            </button>
          )}
        </div>

        {/* Companion Memory Toggle */}
        <div className="pt-4 border-t border-sanctuary-divider flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-sanctuary-deep">Companion Memory</p>
            <p className="text-xs text-sanctuary-subtle">
              {db.settings.memoryEnabled
                ? `On — Anbu remembers ${db.memories.length} note${db.memories.length === 1 ? '' : 's'} and your living profile.`
                : 'Off — Anbu will not save new memories or use saved memories in chat.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={db.settings.memoryEnabled}
            onClick={() => void onUpdateSettings({ memoryEnabled: !db.settings.memoryEnabled })}
            className={`inline-flex items-center gap-1.5 min-h-[38px] rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer shrink-0 ${
              db.settings.memoryEnabled
                ? 'bg-sanctuary-deep text-sanctuary-light'
                : 'border border-sanctuary-mist bg-sanctuary-paper text-sanctuary-muted'
            }`}
          >
            <span>{db.settings.memoryEnabled ? 'Memory On' : 'Memory Off'}</span>
          </button>
        </div>

        {/* 1-Click Export Data */}
        <div className="pt-4 border-t border-sanctuary-divider space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-sanctuary-deep flex items-center gap-1.5">
                <Download className="w-4 h-4 text-sanctuary-pine" />
                <span>Export Your Data</span>
              </p>
              <p className="text-xs text-sanctuary-subtle">
                Download your pillars, stories, notes, Win Wall, and memories in one click.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleExportClick('json')}
                className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-sanctuary-pine" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportClick('markdown')}
                className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Markdown</span>
              </button>
            </div>
          </div>
          {exportNotice && (
            <p className="text-xs font-semibold text-sanctuary-pine">{exportNotice}</p>
          )}
        </div>

        {/* Clear Memory & Reset Data Controls */}
        <div className="pt-4 border-t border-sanctuary-divider space-y-3">
          <div>
            <p className="text-sm font-semibold text-[#8E4B37]">Reset Memory &amp; Data</p>
            <p className="text-xs text-sanctuary-subtle mt-0.5">
              Clears both this device and your synced cloud account immediately.
            </p>
          </div>

          {resetNotice && (
            <p className="text-xs font-semibold text-sanctuary-pine">{resetNotice}</p>
          )}
          {resetError && (
            <p className="text-xs font-semibold text-crisis-red">{resetError}</p>
          )}

          {confirmAction ? (
            <div className="rounded-2xl bg-[#FDF8F5] border border-[#E6CFC6] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-sanctuary-deep font-medium">
                {confirmAction === 'chat'
                  ? 'Clear all messages from Anbu chat (both here and cloud)?'
                  : confirmAction === 'memories'
                  ? 'Clear everything Anbu remembers about you (memories & personal profile)?'
                  : 'Wipe everything (chats, memories, stories, quests, mood history, custom pillars) and reboot Anbu as a fresh blank slate?'}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => {
                    setConfirmAction(null);
                    setResetError(null);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-sanctuary-muted disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleConfirmReset()}
                  className="rounded-xl bg-sanctuary-amber-dark text-white px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {isResetting
                    ? confirmAction === 'all'
                      ? 'Wiping…'
                      : 'Clearing…'
                    : 'Confirm'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => {
                  setResetError(null);
                  setConfirmAction('chat');
                }}
                className="rounded-xl border border-[#DFC7BE] bg-white hover:bg-[#FAF0EC] px-3.5 py-2 text-xs font-semibold text-[#7E4332] disabled:opacity-50 cursor-pointer"
              >
                Clear Chat
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => {
                  setResetError(null);
                  setConfirmAction('memories');
                }}
                className="rounded-xl border border-[#DFC7BE] bg-white hover:bg-[#FAF0EC] px-3.5 py-2 text-xs font-semibold text-[#7E4332] disabled:opacity-50 cursor-pointer"
              >
                Clear Memory
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => {
                  setResetError(null);
                  setConfirmAction('all');
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-sanctuary-amber-dark hover:bg-[#9E4C35] text-white px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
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
