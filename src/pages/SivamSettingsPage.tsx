import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellOff,
  Check,
  ChevronDown,
  Clock,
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
  Pencil,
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
  Table2,
  Ticket,
  Trash2,
  Tv,
  UserCheck,
  UserX,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  FREE_TIER_LIMITS,
  type ActivationCodeRecord,
  type AdminUserRecord,
  type AvatarStyle,
  type CheckInSchedule,
  type CompanionSettings,
  type ConversationLanguageMode,
  type MaintenanceModeState,
  type MemoryCategory,
  type MemoryItem,
  type MicInputMode,
  type NavPage,
  type PersonaCalibration,
  type SivamDatabase,
  type SivamMoodMode,
  type UiThemeId,
  type UserBillingSubscription,
  type UserPersonaFile,
  type UserProfile,
} from '../types';
import { WhatAnbuKnowsSection } from '../components/WhatAnbuKnowsSection';
import {
  cancelRazorpaySubscriptionApi,
  getDefaultFreeBillingSubscription,
  getRemainingFreeMessages,
  isEffectivePro,
  type AdminUserBillingSummary,
} from '../services/billingClient';
import {
  isAdminEmail,
  REQUEST_ACCESS_ACTIVATION_CODE,
  TRIAL_3DAY_ACTIVATION_CODE,
} from '../services/sivamFirestore';
import { formatIstDate, formatIstDateTime } from '../utils/istTime';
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
  userPhotoUrl?: string;
  adminUsers?: AdminUserRecord[];
  usersLoading?: boolean;
  onRefreshUsers?: () => Promise<void>;
  onUpdateUserAccess?: (
    targetUid: string,
    patch: { disabled?: boolean; activated?: boolean; role?: 'member' | 'admin' }
  ) => Promise<void>;
  adminBillingSummaries?: Record<string, AdminUserBillingSummary>;
  onGrantThreeDayTrial?: (targetUid: string, targetEmail: string) => Promise<void>;
  onDeleteUser?: (targetUid: string, targetEmail: string) => Promise<void>;
  activationCodes?: ActivationCodeRecord[];
  codesLoading?: boolean;
  onRefreshActivationCodes?: () => Promise<void>;
  onCreateActivationCode?: (input: {
    customCode?: string;
    label: string;
    maxUses: number;
    grantsRole?: 'member' | 'admin';
    durationDays?: number | null;
  }) => Promise<ActivationCodeRecord>;
  onToggleActivationCode?: (code: string, active: boolean) => Promise<void>;
  onDeleteActivationCode?: (code: string) => Promise<void>;
  onRevokeOtherActivationCodes?: () => Promise<void>;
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
  vaultUnlocked?: boolean;
  vaultMode?: 'passphrase' | 'auto' | 'uninitialized';
  onConfigurePrivacyPassphrase?: (passphrase: string) => Promise<void>;
  onUnlockPrivacyVault?: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  onLockPrivacyVault?: () => void;
  subscription?: UserBillingSubscription;
  isPro?: boolean;
  onOpenUpgrade?: (reason?: string) => void;
  onSubscriptionChange?: (next: UserBillingSubscription) => void;
  onRedeemBillingCode?: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onReplaceUserPersona?: (next: UserPersonaFile) => Promise<void> | void;
  onAddMemory?: (
    text: string,
    category: MemoryCategory
  ) => Promise<{ ok: boolean; reason?: string; item?: MemoryItem }>;
  onUpdateMemory?: (
    id: string,
    text: string,
    category: MemoryCategory
  ) => Promise<void>;
  onDeleteMemory?: (id: string) => Promise<void>;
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
  userPhotoUrl,
  adminUsers = [],
  usersLoading = false,
  onRefreshUsers,
  onUpdateUserAccess,
  adminBillingSummaries = {},
  onGrantThreeDayTrial,
  onDeleteUser,
  activationCodes = [],
  codesLoading = false,
  onRefreshActivationCodes,
  onCreateActivationCode,
  onToggleActivationCode,
  onDeleteActivationCode,
  onRevokeOtherActivationCodes,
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
  vaultUnlocked = true,
  vaultMode = 'auto',
  onConfigurePrivacyPassphrase,
  onUnlockPrivacyVault,
  onLockPrivacyVault,
  subscription,
  isPro: isProProp,
  onOpenUpgrade,
  onSubscriptionChange,
  onRedeemBillingCode,
  onReplaceUserPersona,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
}) => {
  const effectiveSub = subscription || getDefaultFreeBillingSubscription();
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('anbu_scroll_to_knows') === '1') {
        window.sessionStorage.removeItem('anbu_scroll_to_knows');
        window.setTimeout(() => {
          document.getElementById('what-anbu-knows')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  const [countdownNowMs, setCountdownNowMs] = useState(() => Date.now());
  const trialEndIso = effectiveSub.trialEndsAt || effectiveSub.currentPeriodEnd || null;
  const trialEndMs = trialEndIso ? Date.parse(trialEndIso) : Number.NaN;
  const hasActiveTrialCountdown =
    effectiveSub.status === 'trialing' &&
    Number.isFinite(trialEndMs) &&
    trialEndMs > countdownNowMs;
  const effectiveIsPro =
    effectiveSub.status === 'trialing'
      ? isEffectivePro(effectiveSub, countdownNowMs)
      : (isProProp ?? isEffectivePro(effectiveSub, countdownNowMs));
  const isPromo3DayTrial = effectiveSub.status === 'trialing' && !effectiveSub.subscriptionId;
  const promoTrialDays =
    typeof effectiveSub.trialDays === 'number' && effectiveSub.trialDays > 0
      ? effectiveSub.trialDays
      : isPromo3DayTrial
      ? 3
      : 7;
  const isAdminProAccess =
    effectiveIsPro &&
    !effectiveSub.subscriptionId &&
    !isPromo3DayTrial &&
    effectiveSub.promoCode === 'ADMIN';
  const remainingFreeMsgs = getRemainingFreeMessages(effectiveSub);
  const [confirmCancelSub, setConfirmCancelSub] = useState(false);
  const [cancelingSub, setCancelingSub] = useState(false);
  const [billingNotice, setBillingNotice] = useState<string | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [redeemingCode, setRedeemingCode] = useState(false);

  useEffect(() => {
    setCountdownNowMs(Date.now());
    if (!hasActiveTrialCountdown) return;
    const timer = window.setInterval(() => {
      setCountdownNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasActiveTrialCountdown, trialEndIso]);

  const remainingTrialMs =
    effectiveIsPro && effectiveSub.status === 'trialing' && Number.isFinite(trialEndMs)
      ? Math.max(0, trialEndMs - countdownNowMs)
      : 0;
  const trialTotalDurationMs = promoTrialDays * 24 * 3600 * 1000;
  const trialProgressPct =
    remainingTrialMs > 0
      ? Math.min(100, Math.max(2, Math.round((remainingTrialMs / trialTotalDurationMs) * 100)))
      : 0;
  const countdownTotalSec = Math.floor(remainingTrialMs / 1000);
  const countdownDays = Math.floor(countdownTotalSec / 86400);
  const countdownHours = Math.floor((countdownTotalSec % 86400) / 3600);
  const countdownMinutes = Math.floor((countdownTotalSec % 3600) / 60);
  const countdownSeconds = countdownTotalSec % 60;

  const handleConfirmCancelSubscription = async () => {
    setBillingError(null);
    setBillingNotice(null);
    setCancelingSub(true);
    try {
      const res = await cancelRazorpaySubscriptionApi();
      onSubscriptionChange?.(res.subscription);
      setConfirmCancelSub(false);
      setBillingNotice(
        'Auto-renewal cancelled. You will keep full Pro access until the end of your current period.'
      );
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'Unable to cancel subscription right now.');
    } finally {
      setCancelingSub(false);
    }
  };

  const handleRedeemPromoCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRedeemBillingCode || redeemingCode) return;
    const cleaned = promoCodeInput.trim();
    if (!cleaned) {
      setBillingError('Please enter a trial or admin code first.');
      return;
    }
    setBillingError(null);
    setBillingNotice(null);
    setRedeemingCode(true);
    try {
      const result = await onRedeemBillingCode(cleaned);
      if (!result.ok) {
        setBillingError(result.error || 'That code could not be redeemed.');
      } else {
        setPromoCodeInput('');
        setBillingNotice('Pro access activated on your account!');
      }
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'Could not redeem that code right now.');
    } finally {
      setRedeemingCode(false);
    }
  };
  const [name, setName] = useState(db.profile.name);
  const [savedName, setSavedName] = useState(false);
  const [editingProfileName, setEditingProfileName] = useState(false);
  const [dpLoadError, setDpLoadError] = useState(false);

  type SettingsSectionKey =
    | 'plan'
    | 'voice'
    | 'theme'
    | 'tone'
    | 'kid'
    | 'nudges'
    | 'admin'
    | 'safety';
  const [openSections, setOpenSections] = useState<Record<SettingsSectionKey, boolean>>({
    plan: false,
    voice: false,
    theme: false,
    tone: false,
    kid: false,
    nudges: false,
    admin: false,
    safety: false,
  });
  const toggleSection = (key: SettingsSectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    setDpLoadError(false);
  }, [userPhotoUrl]);

  useEffect(() => {
    if (!editingProfileName) {
      setName(db.profile.name);
    }
  }, [db.profile.name, editingProfileName]);

  // Live Tone Preview state
  const [previewMood, setPreviewMood] = useState<SivamMoodMode>(0);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [previewText, setPreviewText] = useState<string | null>(null);

  // Admin Access Control state
  const [adminTab, setAdminTab] = useState<'users' | 'sheet' | 'keys' | 'maintenance'>('users');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'enabled' | 'disabled' | 'pending'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);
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
  const [codeDurationDays, setCodeDurationDays] = useState<string>('3');
  const [creatingCode, setCreatingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeNotice, setCodeNotice] = useState<string | null>(null);
  const [revokingCodes, setRevokingCodes] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Reset & Export confirmation state
  const [confirmAction, setConfirmAction] = useState<'chat' | 'memories' | 'all' | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Zero-Knowledge Privacy Vault state
  const [vaultPassInput, setVaultPassInput] = useState('');
  const [vaultConfirmInput, setVaultConfirmInput] = useState('');
  const [vaultUnlockInput, setVaultUnlockInput] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultNotice, setVaultNotice] = useState<string | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [showPassSetup, setShowPassSetup] = useState(false);

  const calibration: PersonaCalibration = {
    ...DEFAULT_PERSONA_CALIBRATION,
    ...(db.settings.personaCalibration || {}),
  };
  const activeTone: ToneBalancePreset = detectToneBalancePreset(calibration);

  const schedule: CheckInSchedule = {
    ...DEFAULT_CHECKIN_SCHEDULE,
    ...(db.settings.checkInSchedule || {}),
  };

  const convMode: ConversationLanguageMode =
    db.settings.conversationMode ||
    (db.settings.speechLanguage === 'en-IN' || db.settings.speechLanguage === 'en-US'
      ? 'en'
      : db.settings.speechLanguage === 'auto'
      ? 'ta'
      : 'ta');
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
    if (!effectiveIsPro && !kidMode.enabled) {
      onOpenUpgrade?.(
        'Kid Mode is a Pro feature. Start your 7-day free trial to unlock Kid Mode!'
      );
      return;
    }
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
    if (!effectiveIsPro) {
      onOpenUpgrade?.(
        'Kid Mode is a Pro feature. Start your 7-day free trial to unlock Kid Mode!'
      );
      return;
    }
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
    setPreviewText(sample.text);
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
    setEditingProfileName(false);
    setSavedName(true);
    window.setTimeout(() => setSavedName(false), 2000);
  };

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateActivationCode) return;
    setCodeError(null);
    setCreatingCode(true);
    try {
      const parsedDurationDays =
        codeDurationDays.trim() === ''
          ? codeRole === 'admin'
            ? 0
            : 3
          : Math.max(0, Math.min(365, Math.round(Number(codeDurationDays) || 0)));
      const created = await onCreateActivationCode({
        customCode: customCode.trim() || undefined,
        label: codeLabel.trim() || (codeRole === 'admin' ? 'Admin Invite' : 'Member Invite'),
        maxUses: codeMaxUses,
        grantsRole: codeRole,
        durationDays: parsedDurationDays,
      });
      setCodeLabel('');
      setCustomCode('');
      setCodeMaxUses(1);
      setCodeRole('member');
      setCodeDurationDays('3');
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(created.code).catch(() => undefined);
        setCopiedCode(created.code);
        window.setTimeout(() => setCopiedCode(null), 2000);
      }
    } catch (err) {
      let friendlyMsg = err instanceof Error ? err.message : 'Failed to create activation code.';
      try {
        const parsed = JSON.parse(friendlyMsg) as { error?: string; path?: string };
        if (parsed?.error) {
          friendlyMsg = parsed.error.includes('Missing or insufficient permissions')
            ? `Missing or insufficient permissions for ${parsed.path || 'activationCodes'}. Publish the latest firestore.rules to your Firebase project.`
            : parsed.error;
        }
      } catch {
        // Keep original message
      }
      setCodeError(friendlyMsg);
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

  const handleConfirmDeleteUser = async (u: AdminUserRecord) => {
    if (!onDeleteUser) return;
    setUserActionError(null);
    setDeletingUid(u.uid);
    try {
      await onDeleteUser(u.uid, u.email);
      setConfirmDeleteUid((prev) => (prev === u.uid ? null : prev));
    } catch (err) {
      let friendlyMsg = err instanceof Error ? err.message : 'Could not delete user.';
      try {
        const parsed = JSON.parse(friendlyMsg) as { error?: string; path?: string };
        if (parsed?.error) {
          friendlyMsg = parsed.error.includes('Missing or insufficient permissions')
            ? `Missing or insufficient permissions for ${parsed.path || `users/${u.uid}`}. Publish the latest firestore.rules to your Firebase project and verify your account has active Admin access.`
            : parsed.error;
        }
      } catch {
        // Keep plain error message as-is
      }
      setUserActionError(friendlyMsg);
    } finally {
      setDeletingUid(null);
    }
  };

  const handleGrantUserThreeDayTrial = async (u: AdminUserRecord) => {
    if (!onGrantThreeDayTrial) return;
    setUserActionError(null);
    setUpdatingUid(u.uid);
    try {
      await onGrantThreeDayTrial(u.uid, u.email);
    } catch (err) {
      setUserActionError(
        err instanceof Error ? err.message : 'Could not grant 3-day trial access.'
      );
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleRevokeOtherCodesClick = async () => {
    if (!onRevokeOtherActivationCodes || revokingCodes) return;
    setCodeError(null);
    setCodeNotice(null);
    setRevokingCodes(true);
    try {
      await onRevokeOtherActivationCodes();
      setCodeNotice(
        `All other activation codes have been revoked. Only ${TRIAL_3DAY_ACTIVATION_CODE} (3-day Pro trial) remains active.`
      );
    } catch (err) {
      setCodeError(
        err instanceof Error ? err.message : 'Could not revoke other activation codes.'
      );
    } finally {
      setRevokingCodes(false);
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
    const keyText = (u.activationCodeUsed || '').toLowerCase();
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
    return formatIstDate(d, { month: 'numeric', day: 'numeric', year: 'numeric' });
  };

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => undefined);
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleExportClick = (kind: 'json' | 'markdown') => {
    if (!vaultUnlocked) {
      setExportNotice('Unlock your Privacy Vault with your passphrase first so your backup can be decrypted.');
      return;
    }
    try {
      if (kind === 'json') {
        onExportJson();
        setExportNotice('Decrypted JSON backup downloaded.');
      } else {
        onExportMarkdown();
        setExportNotice('Decrypted Markdown story downloaded.');
      }
      window.setTimeout(() => setExportNotice(null), 2600);
    } catch {
      setExportNotice('Could not start download. Please try again.');
    }
  };

  const handleSavePrivacyPassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onConfigurePrivacyPassphrase || vaultBusy) return;
    setVaultError(null);
    setVaultNotice(null);
    if (vaultPassInput.length < 8) {
      setVaultError('Please choose a passphrase of at least 8 characters.');
      return;
    }
    if (vaultPassInput !== vaultConfirmInput) {
      setVaultError('Passphrases do not match. Please double-check both fields.');
      return;
    }
    setVaultBusy(true);
    try {
      await onConfigurePrivacyPassphrase(vaultPassInput);
      setVaultPassInput('');
      setVaultConfirmInput('');
      setShowPassSetup(false);
      setVaultNotice('Privacy Passphrase active. Private notes, chapters, wins, and memories are now re-encrypted for your key only.');
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Could not update your Privacy Passphrase.');
    } finally {
      setVaultBusy(false);
    }
  };

  const handleUnlockVaultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUnlockPrivacyVault || vaultBusy) return;
    setVaultError(null);
    setVaultNotice(null);
    if (vaultUnlockInput.length < 6) {
      setVaultError('Enter your Privacy Passphrase to unlock your notes.');
      return;
    }
    setVaultBusy(true);
    try {
      const res = await onUnlockPrivacyVault(vaultUnlockInput);
      if (!res.ok) {
        setVaultError(res.error || 'Incorrect passphrase. Please try again.');
      } else {
        setVaultUnlockInput('');
        setVaultNotice('Privacy Vault unlocked for this active session.');
      }
    } finally {
      setVaultBusy(false);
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

  const profileEmail = userEmail || db.profile.email || 'Not set';
  const isPrimaryBootstrapUser = isAdminEmail(profileEmail);
  const profileDisplayName = (db.profile.name || 'Friend').trim() || 'Friend';
  const profileInitials = profileDisplayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'A';
  const convModeLabel =
    convMode === 'en'
      ? 'English'
      : convMode === 'ta'
      ? 'Tamil'
      : convMode === 'tanglish'
      ? 'Tanglish'
      : 'Auto-Match';
  const activeAvatarLabel =
    AVATAR_OPTIONS.find(
      (o) =>
        o.id === (db.settings.avatarStyle === 'sivam_3d' ? 'sivam_rive' : db.settings.avatarStyle)
    )?.label.replace(/\s*\([^)]*\)/, '') || 'Anbu';
  const activeToneLabel =
    TONE_BALANCE_PRESETS.find((p) => p.id === activeTone)?.label || 'Balanced';
  const planSummaryText = effectiveIsPro
    ? isPromo3DayTrial
      ? `${promoTrialDays}-Day Trial · ${effectiveSub.promoCode || TRIAL_3DAY_ACTIVATION_CODE}`
      : effectiveSub.status === 'trialing'
      ? '7-Day Free Trial'
      : isAdminProAccess
      ? 'Pro · Admin'
      : 'Pro Active'
    : `Free · ${remainingFreeMsgs} left today`;

  return (
    <div className="space-y-3 pb-12 max-w-3xl mx-auto">
      <header className="pb-1">
        <h1 className="font-serif text-3xl font-semibold text-sanctuary-deep tracking-tight">
          Settings
        </h1>
        <p className="text-xs sm:text-sm text-sanctuary-muted mt-0.5">
          Your profile and calm workspace preferences.
        </p>
      </header>

      {/* ── PROFILE DETAILS (ALWAYS VISIBLE) ── */}
      <div className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {/* Display Picture */}
            <div className="relative h-16 w-16 rounded-2xl overflow-hidden border border-sanctuary-border bg-sanctuary-deep text-sanctuary-light flex items-center justify-center shrink-0 shadow-2xs">
              {userPhotoUrl && !dpLoadError ? (
                <img
                  src={userPhotoUrl}
                  alt={`${profileDisplayName}'s profile picture`}
                  referrerPolicy="no-referrer"
                  onError={() => setDpLoadError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-lg font-bold tracking-wide select-none">
                  {profileInitials}
                </span>
              )}
            </div>

            {/* Name + Badges */}
            <div className="min-w-0 flex-1">
              {editingProfileName ? (
                <form onSubmit={handleSaveName} className="flex items-center gap-2 max-w-sm">
                  <input
                    id="sivam-display-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    placeholder="What should Anbu call you?"
                    autoFocus
                    className="flex-1 min-w-0 rounded-xl border border-sanctuary-mist bg-sanctuary-paper px-3 py-1.5 text-sm font-medium text-sanctuary-deep focus:outline-none focus:border-sanctuary-deep"
                  />
                  <button
                    type="submit"
                    className="min-h-[34px] rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setName(db.profile.name);
                      setEditingProfileName(false);
                    }}
                    className="min-h-[34px] rounded-xl border border-sanctuary-border bg-white px-2.5 py-1.5 text-xs font-semibold text-sanctuary-muted hover:text-sanctuary-deep cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-sanctuary-deep truncate">
                    {profileDisplayName}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setName(db.profile.name);
                      setEditingProfileName(true);
                    }}
                    aria-label="Edit display name"
                    className="inline-flex items-center gap-1 rounded-lg border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint px-2 py-0.5 text-[11px] font-semibold text-sanctuary-muted hover:text-sanctuary-deep transition cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{savedName ? 'Saved' : 'Edit'}</span>
                  </button>
                </div>
              )}

              <p className="text-xs text-sanctuary-muted truncate mt-0.5">{profileEmail}</p>

              <div className="flex items-center gap-1.5 flex-wrap mt-2">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                    isPrimaryBootstrapUser || isAdmin
                      ? 'bg-sanctuary-deep text-sanctuary-light'
                      : 'bg-sanctuary-paper border border-sanctuary-border text-sanctuary-muted'
                  }`}
                >
                  {isPrimaryBootstrapUser
                    ? 'Primary Admin'
                    : isAdmin
                    ? 'Admin'
                    : 'Member'}
                </span>
                {isPrimaryBootstrapUser && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-sanctuary-paper border border-sanctuary-border text-sanctuary-deep">
                    Bootstrap
                  </span>
                )}
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                    effectiveIsPro
                      ? 'bg-amber-100 text-amber-900 border border-amber-300/80'
                      : 'bg-sanctuary-paper border border-sanctuary-border text-sanctuary-muted'
                  }`}
                >
                  {effectiveIsPro ? (isPromo3DayTrial ? `${promoTrialDays}-Day Trial` : 'Pro') : 'Free Plan'}
                </span>
                {isSignedIn && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                      db.profile.activated || isAdmin
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {db.profile.activated || isAdmin ? 'Activated' : 'Pending'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DFC7BE] bg-[#FDF8F5] hover:bg-[#FAF0EC] px-3.5 py-2 text-xs font-semibold text-[#8E4B37] cursor-pointer self-start sm:self-center shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenOptionalSignIn}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint px-3.5 py-2 text-xs font-semibold text-sanctuary-deep cursor-pointer self-start sm:self-center shrink-0"
            >
              <Cloud className="w-3.5 h-3.5 text-sanctuary-pine" />
              <span>Log In</span>
            </button>
          )}
        </div>

        {/* Other Profile Details */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-sanctuary-divider text-xs">
          <div className="rounded-xl bg-sanctuary-paper/65 border border-sanctuary-border px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-subtle">
              Region
            </p>
            <p className="font-semibold text-sanctuary-deep mt-0.5 truncate">
              {db.profile.countryCode || 'IN'}
            </p>
          </div>
          <div className="rounded-xl bg-sanctuary-paper/65 border border-sanctuary-border px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-subtle">
              Language
            </p>
            <p className="font-semibold text-sanctuary-deep mt-0.5 truncate">
              {convModeLabel}
            </p>
          </div>
          <div className="rounded-xl bg-sanctuary-paper/65 border border-sanctuary-border px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-subtle">
              Access Key
            </p>
            <p className="font-mono font-semibold text-sanctuary-deep mt-0.5 truncate">
              {db.profile.activationCodeUsed || (isPrimaryBootstrapUser ? 'BOOTSTRAP' : 'NONE')}
            </p>
          </div>
          <div className="rounded-xl bg-sanctuary-paper/65 border border-sanctuary-border px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sanctuary-subtle">
              Companion
            </p>
            <p className="font-semibold text-sanctuary-deep mt-0.5 truncate">
              {activeAvatarLabel} · {selectedVoice}
            </p>
          </div>
        </div>
      </div>

      {/* ── 0. SUBSCRIPTION & PLAN (DROPDOWN) ── */}
      <section className="rounded-2xl bg-white border border-sanctuary-border overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('plan')}
          aria-expanded={openSections.plan}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sanctuary-paper/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                effectiveIsPro
                  ? 'bg-amber-100 text-amber-800 border border-amber-300/60'
                  : 'bg-sanctuary-paper text-sanctuary-pine border border-sanctuary-border'
              }`}
            >
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-sanctuary-deep">Plan &amp; Billing</p>
              <p className="text-xs text-sanctuary-muted truncate">{planSummaryText}</p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-sanctuary-muted shrink-0 transition-transform duration-200 ${
              openSections.plan ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.plan && (
          <div className="px-5 pb-5 pt-2 border-t border-sanctuary-divider space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 ${
                effectiveIsPro
                  ? 'bg-amber-100 text-amber-800 border border-amber-300/60'
                  : 'bg-sanctuary-paper text-sanctuary-pine border border-sanctuary-border'
              }`}
            >
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-sanctuary-deep">
                  {effectiveIsPro ? "ANBU'DEN Pro" : 'Free Plan'}
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                    effectiveIsPro
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-sanctuary-paper text-sanctuary-muted border border-sanctuary-border'
                  }`}
                >
                  {effectiveIsPro
                    ? isPromo3DayTrial
                      ? `${promoTrialDays}-Day Trial · ${effectiveSub.promoCode || TRIAL_3DAY_ACTIVATION_CODE}`
                      : effectiveSub.status === 'trialing'
                      ? '7-Day Free Trial'
                      : isAdminProAccess
                      ? 'Pro · Admin'
                      : effectiveSub.status === 'past_due'
                      ? 'Payment Grace'
                      : 'PRO'
                    : 'FREE'}
                </span>
              </div>
              {effectiveIsPro ? (
                <p className="text-xs text-sanctuary-muted mt-1 leading-relaxed">
                  {isAdminProAccess
                    ? 'Full Admin Pro access · Unlimited chats, Live Voice, Show Anbu, Kid Mode & Story Weaving unlocked.'
                    : isPromo3DayTrial
                    ? `Full Pro trial unlocked via ${effectiveSub.promoCode || TRIAL_3DAY_ACTIVATION_CODE} (${promoTrialDays} ${promoTrialDays === 1 ? 'day' : 'days'}) · Unlimited chats, Live Voice, Show Anbu & Kid Mode before moving to Free.`
                    : `${
                        effectiveSub.billingCycle === 'yearly'
                          ? 'Yearly Plan (₹1,499/yr)'
                          : 'Monthly Plan (₹199/mo)'
                      }${
                        effectiveSub.currentPeriodEnd
                          ? ` · ${
                              effectiveSub.cancelAtCycleEnd ? 'Access ends' : 'Renews'
                            } on ${formatIstDate(effectiveSub.currentPeriodEnd, {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}`
                          : ' · Unlimited chats, Live Voice, Show Anbu, Kid Mode & Story Weaving unlocked.'
                      }`}
                </p>
              ) : (
                <p className="text-xs text-sanctuary-muted mt-1 leading-relaxed">
                  {remainingFreeMsgs} of {FREE_TIER_LIMITS.dailyMessages} daily conversations remaining today (text or Start Voice) · 3 Core Pillars · 5 Active Quests · Quick Notes (up to 10).
                </p>
              )}
            </div>
          </div>

          {!effectiveIsPro ? (
            <button
              type="button"
              onClick={() =>
                onOpenUpgrade?.(
                  effectiveSub.hasUsedTrial
                    ? 'Upgrade to Pro for unlimited chats, Live Voice, Show Anbu photos, Kid Mode, and Story Weaving.'
                    : 'Start your 7-day free trial — cancel anytime in 1 click before trial ends.'
                )
              }
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-bold transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Crown className="w-4 h-4 text-amber-300" />
              <span>
                {effectiveSub.hasUsedTrial ? 'Upgrade to Pro' : 'Start 7-Day Free Trial'}
              </span>
            </button>
          ) : !effectiveSub.subscriptionId ? (
            isPromo3DayTrial ? (
              <button
                type="button"
                onClick={() =>
                  onOpenUpgrade?.(
                    `Lock in uninterrupted ANBU'DEN Pro before your ${promoTrialDays}-day trial countdown ends.`
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-bold transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Crown className="w-4 h-4 text-amber-300" />
                <span>Upgrade to Keep Pro</span>
              </button>
            ) : null
          ) : effectiveSub.cancelAtCycleEnd ? (
            <span className="inline-flex items-center rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-900 shrink-0">
              Cancellation scheduled
            </span>
          ) : !confirmCancelSub ? (
            <button
              type="button"
              onClick={() => setConfirmCancelSub(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep px-3.5 py-2 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>Manage / Cancel Subscription</span>
            </button>
          ) : (
            <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 shrink-0">
              <span className="text-xs font-semibold text-rose-900">
                Cancel at period end?
              </span>
              <button
                type="button"
                disabled={cancelingSub}
                onClick={() => void handleConfirmCancelSubscription()}
                className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1 text-xs font-bold transition cursor-pointer disabled:opacity-60"
              >
                {cancelingSub ? 'Canceling...' : 'Yes, cancel'}
              </button>
              <button
                type="button"
                disabled={cancelingSub}
                onClick={() => setConfirmCancelSub(false)}
                className="rounded-lg bg-white border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-900 cursor-pointer"
              >
                Keep Pro
              </button>
            </div>
          )}
        </div>

        {/* Live N-Day (or Active Trial) Countdown Banner */}
        {effectiveIsPro && effectiveSub.status === 'trialing' && trialEndIso && remainingTrialMs > 0 && (
          <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-sanctuary-paper to-white p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="text-xs font-bold text-sanctuary-deep">
                  {isPromo3DayTrial
                    ? `${promoTrialDays}-Day Pro Trial Countdown (${effectiveSub.promoCode || TRIAL_3DAY_ACTIVATION_CODE})`
                    : 'Free Trial Countdown'}
                </span>
              </div>
              <span className="text-[11px] font-medium text-sanctuary-muted">
                Ends {formatIstDateTime(trialEndIso, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })} IST · reverts automatically to Free
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { label: 'Days', value: String(countdownDays).padStart(2, '0') },
                { label: 'Hrs', value: String(countdownHours).padStart(2, '0') },
                { label: 'Min', value: String(countdownMinutes).padStart(2, '0') },
                { label: 'Sec', value: String(countdownSeconds).padStart(2, '0') },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className="rounded-xl border border-amber-200/80 bg-white px-2.5 py-2 text-center shadow-2xs"
                >
                  <p className="text-lg sm:text-xl font-extrabold tabular-nums text-sanctuary-deep leading-none">
                    {cell.value}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 mt-1">
                    {cell.label}
                  </p>
                </div>
              ))}
            </div>

            <div className="h-2 w-full rounded-full bg-amber-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-sanctuary-pine transition-all duration-700"
                style={{ width: `${trialProgressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Redeem Trial or Admin Pro Code */}
        {onRedeemBillingCode && isSignedIn && (!effectiveIsPro || isPromo3DayTrial) && (
          <form
            onSubmit={handleRedeemPromoCodeSubmit}
            className="rounded-2xl border border-sanctuary-border bg-sanctuary-paper/70 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <Ticket className="w-4 h-4 text-sanctuary-pine shrink-0" />
              <input
                type="text"
                value={promoCodeInput}
                onChange={(e) => {
                  setPromoCodeInput(e.target.value.toUpperCase());
                  setBillingError(null);
                }}
                placeholder="Enter trial or access code"
                maxLength={32}
                className="w-full rounded-xl border border-sanctuary-mist bg-white px-3 py-1.5 text-xs font-mono uppercase tracking-wider text-sanctuary-deep placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
              />
            </div>
            <button
              type="submit"
              disabled={redeemingCode || !promoCodeInput.trim()}
              className="inline-flex items-center justify-center rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3.5 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              {redeemingCode ? 'Applying...' : 'Apply Code'}
            </button>
          </form>
        )}

        {billingNotice && (
          <p className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-900">
            {billingNotice}
          </p>
        )}
        {billingError && (
          <p className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-800">
            {billingError}
          </p>
        )}
          </div>
        )}
      </section>

      {/* ── 1. LANGUAGE, VOICE & COMPANION (DROPDOWN) ── */}
      <section className="rounded-2xl bg-white border border-sanctuary-border overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('voice')}
          aria-expanded={openSections.voice}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sanctuary-paper/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-sanctuary-paper border border-sanctuary-border text-sanctuary-pine flex items-center justify-center shrink-0">
              <Volume2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-sanctuary-deep">Language &amp; Voice</p>
              <p className="text-xs text-sanctuary-muted truncate">
                {convModeLabel} · {activeAvatarLabel} ({selectedVoice})
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-sanctuary-muted shrink-0 transition-transform duration-200 ${
              openSections.voice ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.voice && (
          <div className="px-5 pb-5 pt-3 border-t border-sanctuary-divider space-y-5">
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
              uiTheme={activeUiThemeId}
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
                  <option value="ta">Conversational Tamil · Default</option>
                  <option value="tanglish">Tanglish (Tamil in English letters)</option>
                  <option value="en">English</option>
                  <option value="auto">Auto-Match (Tamil / Tanglish / English)</option>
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

            {/* Spoken Voice Replies */}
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
          </div>
        )}
      </section>

      {/* ── 2. UI THEME PALETTE SELECTOR (DROPDOWN + 50% SMALLER CARDS) ── */}
      <section className="rounded-2xl bg-white border border-sanctuary-border overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('theme')}
          aria-expanded={openSections.theme}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sanctuary-paper/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-sanctuary-paper border border-sanctuary-border text-sanctuary-pine flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-sanctuary-deep">UI Theme</p>
              <p className="text-xs text-sanctuary-muted truncate">{activeUiTheme.name}</p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-sanctuary-muted shrink-0 transition-transform duration-200 ${
              openSections.theme ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.theme && (
          <div className="px-5 pb-5 pt-3 border-t border-sanctuary-divider space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-sanctuary-muted">
            Active: <span className="font-semibold text-sanctuary-deep">{activeUiTheme.name}</span> ·{' '}
            {activeUiThemeId === 'spidey_comic'
              ? 'Includes the exclusive Spidey avatar while this theme is active.'
              : 'Choose Coastal Calm or any of the 10 custom color palettes.'}
          </p>
          {activeUiThemeId !== DEFAULT_UI_THEME_ID && (
            <button
              type="button"
              onClick={() => handleSelectUiTheme(DEFAULT_UI_THEME_ID)}
              className="rounded-xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              Reset to Default
            </button>
          )}
        </div>

        <div
          role="radiogroup"
          aria-label="UI Theme"
          className="grid grid-cols-3 sm:grid-cols-5 gap-2"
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
                className={`group text-left rounded-xl p-1.5 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sanctuary-deep ${
                  selected
                    ? 'bg-sanctuary-tint ring-2 ring-sanctuary-deep shadow-xs'
                    : 'bg-sanctuary-paper/70 hover:bg-sanctuary-tint/70 border border-sanctuary-border'
                }`}
              >
                {/* Compact 50%-smaller 4-Band Color Swatch Card */}
                <div className="rounded-lg overflow-hidden shadow-2xs border border-black/8">
                  <div className="flex flex-col">
                    {theme.swatches.map((hex, idx) => (
                      <span
                        key={`${theme.id}-${idx}`}
                        className="block h-1.5 w-full"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="bg-white/95 px-1.5 py-1 flex items-center justify-center">
                    <span
                      className="block h-1.5 w-full max-w-[70%] rounded-full shadow-inner border border-black/5"
                      style={{ background: theme.pillGradient }}
                    />
                  </div>
                </div>

                <div className="mt-1 px-0.5 flex items-center justify-between gap-1">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-sanctuary-deep truncate leading-tight">
                      {theme.name}
                    </p>
                    {theme.id === 'spidey_comic' && (
                      <p className="text-[9px] font-medium text-sanctuary-muted truncate leading-tight">
                        + Spidey avatar
                      </p>
                    )}
                  </div>
                  {selected && (
                    <span className="h-3.5 w-3.5 rounded-full bg-sanctuary-deep text-sanctuary-light flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
          </div>
        )}
      </section>

      {/* ── 3. TONE BALANCE (DROPDOWN) ── */}
      <section className="rounded-2xl bg-white border border-sanctuary-border overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('tone')}
          aria-expanded={openSections.tone}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sanctuary-paper/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-sanctuary-paper border border-sanctuary-border text-sanctuary-pine flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-sanctuary-deep">Tone Balance</p>
              <p className="text-xs text-sanctuary-muted truncate">{activeToneLabel}</p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-sanctuary-muted shrink-0 transition-transform duration-200 ${
              openSections.tone ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.tone && (
          <div className="px-5 pb-5 pt-3 border-t border-sanctuary-divider space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-sanctuary-muted">
            Pick Anbu’s everyday energy — it naturally adapts to your mood.
          </p>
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
                className={`text-left rounded-2xl border p-4 transition cursor-pointer sm:last:col-span-2 ${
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
          </div>
        )}
      </section>

      {/* ── 3B. KID MODE (DROPDOWN) ── */}
      <section className="rounded-2xl bg-white border border-sanctuary-border overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('kid')}
          aria-expanded={openSections.kid}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sanctuary-paper/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 transition ${
                effectiveIsPro && kidMode.enabled
                  ? 'bg-amber-100 text-amber-800 border border-amber-300/60'
                  : 'bg-sanctuary-paper border border-sanctuary-border text-sanctuary-pine'
              }`}
            >
              <Smile className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-bold text-sanctuary-deep">Kid Mode</p>
                {!effectiveIsPro && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-900">
                    Pro
                  </span>
                )}
              </div>
              <p className="text-xs text-sanctuary-muted truncate">
                {effectiveIsPro && kidMode.enabled
                  ? `Active${kidMode.childName ? ` · ${kidMode.childName}` : ''}`
                  : !effectiveIsPro
                  ? 'Pro feature · Playful child companion'
                  : 'Off'}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-sanctuary-muted shrink-0 transition-transform duration-200 ${
              openSections.kid ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.kid && (
          <div className="px-5 pb-5 pt-3 border-t border-sanctuary-divider space-y-5">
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
                {!effectiveIsPro && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900">
                    <Crown className="w-2.5 h-2.5 text-amber-600" />
                    Pro
                  </span>
                )}
                <span className="text-xs font-semibold text-sanctuary-muted">
                  · {effectiveIsPro && kidMode.enabled ? 'Active' : 'Off'}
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
            aria-checked={effectiveIsPro && kidMode.enabled}
            aria-label={effectiveIsPro && kidMode.enabled ? 'Turn off Kid Mode' : 'Turn on Kid Mode'}
            onClick={handleToggleKidMaster}
            className={`inline-flex items-center gap-2.5 self-start sm:self-auto min-h-[44px] rounded-2xl px-4 py-2 text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap ${
              effectiveIsPro && kidMode.enabled
                ? 'bg-sanctuary-deep text-sanctuary-light border-sanctuary-deep shadow-xs'
                : 'bg-sanctuary-paper text-sanctuary-deep border-sanctuary-mist hover:bg-sanctuary-tint'
            }`}
          >
            {!effectiveIsPro ? (
              <>
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>Unlock with Pro Trial</span>
              </>
            ) : (
              <>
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
              </>
            )}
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
          </div>
        )}
      </section>

      {/* ── 4. CHECK-IN NUDGES & QUIET MODE (DROPDOWN) ── */}
      <section className="rounded-2xl bg-white border border-sanctuary-border overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('nudges')}
          aria-expanded={openSections.nudges}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sanctuary-paper/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-sanctuary-paper border border-sanctuary-border text-sanctuary-pine flex items-center justify-center shrink-0">
              <BellOff className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-sanctuary-deep">Check-In Nudges</p>
              <p className="text-xs text-sanctuary-muted truncate">
                {schedule.pausedAll
                  ? 'Quiet Mode On'
                  : `${[schedule.morningEnabled && 'Morning', schedule.eveningEnabled && 'Evening']
                      .filter(Boolean)
                      .join(' & ') || 'Off'}`}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-sanctuary-muted shrink-0 transition-transform duration-200 ${
              openSections.nudges ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.nudges && (
          <div className="px-5 pb-5 pt-3 border-t border-sanctuary-divider space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs text-sanctuary-muted">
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
          </div>
        )}
      </section>

      {/* ── 4. ADMIN ACCESS CONTROL (DROPDOWN, VISIBLE ONLY TO ADMIN) ── */}
      {isAdmin && (
        <section className="rounded-2xl bg-white border border-sanctuary-mist overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection('admin')}
            aria-expanded={openSections.admin}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sanctuary-paper/60 transition cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sanctuary-deep text-sanctuary-light flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-sanctuary-deep">Admin Access Control</p>
                <p className="text-xs text-sanctuary-muted truncate">
                  {totalUsersCount} {totalUsersCount === 1 ? 'user' : 'users'} ·{' '}
                  {activationCodes.length} {activationCodes.length === 1 ? 'key' : 'keys'}
                  {maintenanceMode?.enabled ? ' · 404 Live' : ''}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-sanctuary-muted shrink-0 transition-transform duration-200 ${
                openSections.admin ? 'rotate-180' : ''
              }`}
            />
          </button>

          {openSections.admin && (
            <div className="px-5 pb-5 pt-3 border-t border-sanctuary-divider space-y-5">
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
                  View all {"ANBU'DEN"} users, enable or disable access instantly, manage roles, and control activation keys.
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
                  onClick={() => setAdminTab('sheet')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    adminTab === 'sheet'
                      ? 'bg-sanctuary-deep text-sanctuary-light shadow-xs'
                      : 'text-sanctuary-muted hover:text-sanctuary-deep'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Admin Sheet ({totalUsersCount})</span>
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
                  <span>Activation Keys ({activationCodes.length})</span>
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

              {adminTab !== 'maintenance' &&
                ((adminTab === 'users' || adminTab === 'sheet')
                  ? onRefreshUsers
                  : onRefreshActivationCodes) && (
                <button
                  type="button"
                  onClick={() => {
                    if (adminTab === 'users' || adminTab === 'sheet') {
                      void onRefreshUsers?.();
                    } else {
                      void onRefreshActivationCodes?.();
                    }
                  }}
                  disabled={(adminTab === 'users' || adminTab === 'sheet') ? usersLoading : codesLoading}
                  title="Refresh"
                  aria-label="Refresh admin data"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      ((adminTab === 'users' || adminTab === 'sheet') ? usersLoading : codesLoading)
                        ? 'animate-spin'
                        : ''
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
                    const isPrimaryAdmin = isAdminEmail(u.email);
                    const isSelf = u.uid === currentUid;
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

                    const billingSummary = adminBillingSummaries[u.uid];
                    const trialSummaryEndMs = billingSummary?.trialEndsAt
                      ? Date.parse(billingSummary.trialEndsAt)
                      : Number.NaN;
                    const trialHoursLeft =
                      billingSummary?.status === 'trialing' &&
                      Number.isFinite(trialSummaryEndMs) &&
                      trialSummaryEndMs > countdownNowMs
                        ? Math.max(1, Math.ceil((trialSummaryEndMs - countdownNowMs) / 3_600_000))
                        : 0;
                    const proChipLabel =
                      billingSummary?.promoCode === 'ADMIN'
                        ? 'Admin Pro'
                        : trialHoursLeft > 0
                        ? `${billingSummary?.promoCode ? `${billingSummary.promoCode} Trial` : 'Trial'} · ${
                            trialHoursLeft >= 24
                              ? `${Math.floor(trialHoursLeft / 24)}d ${trialHoursLeft % 24}h left`
                              : `${trialHoursLeft}h left`
                          }`
                        : billingSummary?.effectiveIsPro
                        ? 'Pro Active'
                        : null;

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
                                isPrimaryAdmin || u.role === 'admin'
                                  ? 'bg-sanctuary-deep text-sanctuary-light'
                                  : 'bg-sanctuary-paper border border-sanctuary-border text-sanctuary-muted'
                              }`}
                            >
                              {isPrimaryAdmin
                                ? 'Primary Admin'
                                : u.role === 'admin'
                                ? 'Admin'
                                : 'User'}
                            </span>
                            {isPrimaryAdmin && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-sanctuary-paper border border-sanctuary-border text-sanctuary-deep">
                                Bootstrap
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                            {proChipLabel && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300/70">
                                {proChipLabel}
                              </span>
                            )}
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
                              {onGrantThreeDayTrial && (
                                <button
                                  type="button"
                                  disabled={busyRow || deletingUid === u.uid}
                                  onClick={() => void handleGrantUserThreeDayTrial(u)}
                                  title="Grant 3-day Pro trial (ANBU03)"
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 transition cursor-pointer disabled:opacity-50"
                                >
                                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                                  <span>{busyRow ? '...' : '3-Day Trial'}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={busyRow || deletingUid === u.uid}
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
                                  disabled={busyRow || deletingUid === u.uid}
                                  onClick={() => void handleApprovePendingUser(u)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>{isAccessRequest ? 'Approve Access' : 'Activate'}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={busyRow || deletingUid === u.uid}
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

                              {onDeleteUser && (
                                confirmDeleteUid === u.uid ? (
                                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-2 py-1">
                                    <button
                                      type="button"
                                      disabled={deletingUid === u.uid}
                                      onClick={() => void handleConfirmDeleteUser(u)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>{deletingUid === u.uid ? 'Deleting...' : 'Confirm Delete'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingUid === u.uid}
                                      onClick={() => setConfirmDeleteUid(null)}
                                      className="rounded-lg px-2 py-1 text-xs font-semibold text-sanctuary-muted hover:text-sanctuary-deep hover:bg-white transition cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyRow || deletingUid === u.uid}
                                    onClick={() => {
                                      setUserActionError(null);
                                      setConfirmDeleteUid(u.uid);
                                    }}
                                    title={`Delete user ${u.name || u.email}`}
                                    aria-label={`Delete user ${u.name || u.email}`}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                )
                              )}
                            </>
                          ) : (
                            <span className="text-xs font-semibold text-sanctuary-subtle px-2">
                              {isPrimaryAdmin ? 'Protected' : 'You'}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : adminTab === 'sheet' ? (
            <div className="space-y-4">
              {/* KPI Filter Summary Row */}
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

              {/* Search + Filter + Export CSV */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-sanctuary-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filter admin sheet by name, email, or key..."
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

                <button
                  type="button"
                  onClick={() => {
                    const csvEscape = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
                    const headers = ['#', 'Name', 'Email', 'Role', 'Status', 'Plan / Trial', 'Key', 'Joined', 'UID'];
                    const rows = filteredAdminUsers.map((u, idx) => {
                      const isPrimaryAdmin = isAdminEmail(u.email);
                      const roleLabel = isPrimaryAdmin
                        ? 'Primary Admin (Bootstrap)'
                        : u.role === 'admin'
                        ? 'Admin'
                        : 'User';
                      const statusLabel = u.disabled
                        ? 'Disabled'
                        : u.activated
                        ? 'Enabled'
                        : u.activationCodeUsed === REQUEST_ACCESS_ACTIVATION_CODE
                        ? 'Access Requested'
                        : 'Pending';
                      const billingSummary = adminBillingSummaries[u.uid];
                      const trialEndMsRow = billingSummary?.trialEndsAt
                        ? Date.parse(billingSummary.trialEndsAt)
                        : Number.NaN;
                      const trialHours =
                        billingSummary?.status === 'trialing' &&
                        Number.isFinite(trialEndMsRow) &&
                        trialEndMsRow > countdownNowMs
                          ? Math.max(1, Math.ceil((trialEndMsRow - countdownNowMs) / 3_600_000))
                          : 0;
                      const planLabel =
                        billingSummary?.promoCode === 'ADMIN'
                          ? 'Admin Pro'
                          : trialHours > 0
                          ? `${billingSummary?.promoCode ? `${billingSummary.promoCode} Trial` : 'Trial'} (${
                              trialHours >= 24
                                ? `${Math.floor(trialHours / 24)}d ${trialHours % 24}h left`
                                : `${trialHours}h left`
                            })`
                          : billingSummary?.effectiveIsPro
                          ? 'Pro Active'
                          : 'Free';
                      const keyLabel = u.activationCodeUsed || (isPrimaryAdmin ? 'BOOTSTRAP' : 'NONE');
                      return [
                        String(idx + 1),
                        u.name || 'Friend',
                        u.email || '',
                        roleLabel,
                        statusLabel,
                        planLabel,
                        keyLabel,
                        formatShortDate(u.createdAt || u.updatedAt),
                        u.uid,
                      ]
                        .map(csvEscape)
                        .join(',');
                    });
                    const csvContent = [headers.map(csvEscape).join(','), ...rows].join('\n');
                    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `anbuden-admin-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  disabled={filteredAdminUsers.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint px-3.5 py-2.5 text-xs font-semibold text-sanctuary-deep transition cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>

              {/* Admin Spreadsheet Table */}
              {filteredAdminUsers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-sanctuary-border bg-sanctuary-paper/60 px-4 py-6 text-center text-xs text-sanctuary-subtle">
                  {usersLoading ? 'Loading admin sheet...' : 'No users match this filter.'}
                </div>
              ) : (
                <div className="rounded-2xl border border-sanctuary-border bg-white overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-sanctuary-divider bg-sanctuary-paper/90 text-[10px] font-bold uppercase tracking-wider text-sanctuary-muted">
                          <th className="py-2.5 pl-3.5 pr-2 w-10">#</th>
                          <th className="py-2.5 px-2.5">Name</th>
                          <th className="py-2.5 px-2.5">Email</th>
                          <th className="py-2.5 px-2.5">Role</th>
                          <th className="py-2.5 px-2.5">Status</th>
                          <th className="py-2.5 px-2.5">Plan / Trial</th>
                          <th className="py-2.5 px-2.5">Key</th>
                          <th className="py-2.5 px-2.5">Joined</th>
                          <th className="py-2.5 pl-2.5 pr-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sanctuary-divider/70">
                        {filteredAdminUsers.map((u, idx) => {
                          const isPrimaryAdmin = isAdminEmail(u.email);
                          const isSelf = u.uid === currentUid;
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
                            ? { label: 'Access Req', cls: 'bg-amber-100 text-amber-900' }
                            : { label: 'Pending', cls: 'bg-amber-100 text-amber-800' };

                          const billingSummary = adminBillingSummaries[u.uid];
                          const trialSummaryEndMs = billingSummary?.trialEndsAt
                            ? Date.parse(billingSummary.trialEndsAt)
                            : Number.NaN;
                          const trialHoursLeft =
                            billingSummary?.status === 'trialing' &&
                            Number.isFinite(trialSummaryEndMs) &&
                            trialSummaryEndMs > countdownNowMs
                              ? Math.max(1, Math.ceil((trialSummaryEndMs - countdownNowMs) / 3_600_000))
                              : 0;
                          const proChipLabel =
                            billingSummary?.promoCode === 'ADMIN'
                              ? 'Admin Pro'
                              : trialHoursLeft > 0
                              ? `${billingSummary?.promoCode ? `${billingSummary.promoCode}` : 'Trial'} · ${
                                  trialHoursLeft >= 24
                                    ? `${Math.floor(trialHoursLeft / 24)}d ${trialHoursLeft % 24}h`
                                    : `${trialHoursLeft}h`
                                }`
                              : billingSummary?.effectiveIsPro
                              ? 'Pro Active'
                              : 'Free';

                          return (
                            <tr
                              key={u.uid}
                              className={`transition-colors ${
                                u.disabled
                                  ? 'bg-rose-50/40 hover:bg-rose-50/70'
                                  : 'hover:bg-sanctuary-paper/55'
                              }`}
                            >
                              <td className="py-2.5 pl-3.5 pr-2 font-mono text-[11px] text-sanctuary-subtle tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-2.5 font-semibold text-sanctuary-deep whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="max-w-[140px] truncate">{u.name}</span>
                                  {isSelf && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sanctuary-tint text-sanctuary-pine">
                                      You
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 text-sanctuary-muted max-w-[200px] truncate">
                                {u.email}
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                                    isPrimaryAdmin || u.role === 'admin'
                                      ? 'bg-sanctuary-deep text-sanctuary-light'
                                      : 'bg-sanctuary-paper border border-sanctuary-border text-sanctuary-muted'
                                  }`}
                                >
                                  {isPrimaryAdmin
                                    ? 'Primary Admin'
                                    : u.role === 'admin'
                                    ? 'Admin'
                                    : 'User'}
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${statusBadge.cls}`}
                                >
                                  {statusBadge.label}
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                                    proChipLabel !== 'Free'
                                      ? 'bg-amber-100 text-amber-900 border border-amber-300/70'
                                      : 'bg-sanctuary-paper text-sanctuary-subtle border border-sanctuary-border'
                                  }`}
                                >
                                  {proChipLabel}
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono text-[11px] font-semibold text-sanctuary-deep whitespace-nowrap">
                                {keyLabel}
                              </td>
                              <td className="py-2.5 px-2.5 text-[11px] text-sanctuary-muted whitespace-nowrap tabular-nums">
                                {formatShortDate(u.createdAt || u.updatedAt)}
                              </td>
                              <td className="py-2.5 pl-2.5 pr-3.5 text-right whitespace-nowrap">
                                {canModify ? (
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    {onGrantThreeDayTrial && (
                                      <button
                                        type="button"
                                        disabled={busyRow || deletingUid === u.uid}
                                        onClick={() => void handleGrantUserThreeDayTrial(u)}
                                        title="Grant 3-day Pro trial (ANBU03)"
                                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900 transition cursor-pointer disabled:opacity-50"
                                      >
                                        <Clock className="w-3 h-3 text-amber-700" />
                                        <span>{busyRow ? '...' : '3d Trial'}</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={busyRow || deletingUid === u.uid}
                                      onClick={() => void handleToggleUserRole(u)}
                                      title={u.role === 'admin' ? 'Remove Admin' : 'Make Admin'}
                                      className="inline-flex items-center gap-1 rounded-lg border border-sanctuary-border bg-sanctuary-paper hover:bg-sanctuary-tint px-2 py-1 text-[11px] font-semibold text-sanctuary-deep transition cursor-pointer disabled:opacity-50"
                                    >
                                      <Crown className="w-3 h-3 text-sanctuary-pine" />
                                      <span>{u.role === 'admin' ? 'Demote' : 'Admin'}</span>
                                    </button>
                                    {!u.activated && !u.disabled && (
                                      <button
                                        type="button"
                                        disabled={busyRow || deletingUid === u.uid}
                                        onClick={() => void handleApprovePendingUser(u)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white transition cursor-pointer disabled:opacity-50"
                                      >
                                        <UserCheck className="w-3 h-3" />
                                        <span>{isAccessRequest ? 'Approve' : 'Activate'}</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={busyRow || deletingUid === u.uid}
                                      onClick={() => void handleToggleUserDisabled(u)}
                                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold border transition cursor-pointer disabled:opacity-50 ${
                                        u.disabled
                                          ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
                                          : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                                      }`}
                                    >
                                      {u.disabled ? (
                                        <>
                                          <UserCheck className="w-3 h-3" />
                                          <span>Enable</span>
                                        </>
                                      ) : (
                                        <>
                                          <UserX className="w-3 h-3" />
                                          <span>Disable</span>
                                        </>
                                      )}
                                    </button>
                                    {onDeleteUser &&
                                      (confirmDeleteUid === u.uid ? (
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={deletingUid === u.uid}
                                            onClick={() => void handleConfirmDeleteUser(u)}
                                            className="rounded-lg bg-rose-600 hover:bg-rose-700 px-2 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                                          >
                                            {deletingUid === u.uid ? '...' : 'Confirm'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={deletingUid === u.uid}
                                            onClick={() => setConfirmDeleteUid(null)}
                                            className="rounded-lg border border-sanctuary-border px-1.5 py-1 text-[11px] font-semibold text-sanctuary-muted hover:text-sanctuary-deep cursor-pointer"
                                          >
                                            No
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={busyRow || deletingUid === u.uid}
                                          onClick={() => {
                                            setUserActionError(null);
                                            setConfirmDeleteUid(u.uid);
                                          }}
                                          title={`Delete ${u.name || u.email}`}
                                          className="inline-flex items-center rounded-lg border border-rose-200 bg-white hover:bg-rose-50 p-1 text-rose-700 transition cursor-pointer disabled:opacity-50"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      ))}
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-semibold text-sanctuary-subtle">
                                    {isPrimaryAdmin ? 'Protected (Bootstrap)' : 'You'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : adminTab === 'keys' ? (
            <div className="space-y-4">
              {/* Dynamic Single-Use & Limited Invite Key Policy Notice */}
              <div className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-sanctuary-deep">
                    Managed Trial &amp; Activation Keys
                  </p>
                  <p className="text-[11px] text-sanctuary-muted mt-0.5 leading-relaxed">
                    <span className="font-mono font-semibold text-sanctuary-deep">{TRIAL_3DAY_ACTIVATION_CODE}</span>{' '}
                    grants 3-day Pro trial access, or set custom{' '}
                    <span className="font-semibold text-sanctuary-deep">N-Days</span> per key before auto-moving to the Free plan (10 inputs/day).{' '}
                    <span className="font-mono font-semibold text-sanctuary-deep">{REQUEST_ACCESS_ACTIVATION_CODE}</span>{' '}
                    queues pending admin approval.
                  </p>
                </div>

                {onRevokeOtherActivationCodes && (
                  <button
                    type="button"
                    disabled={revokingCodes}
                    onClick={() => void handleRevokeOtherCodesClick()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700 transition cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                  >
                    <span>{revokingCodes ? 'Revoking...' : 'Revoke Other Codes'}</span>
                  </button>
                )}
              </div>

              {codeNotice && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-900">
                  {codeNotice}
                </div>
              )}
              {codeError && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs text-rose-800">
                  {codeError}
                </div>
              )}

              {/* Create Custom Activation Key Form */}
              <form
                onSubmit={handleGenerateCode}
                className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border p-3.5 space-y-2"
              >
                <div className="grid grid-cols-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.15fr)_minmax(0,0.8fr)_minmax(0,0.95fr)_minmax(0,0.85fr)_auto] gap-2.5 items-end">
                  <div className="col-span-2 md:col-span-1">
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

                  <div className="col-span-2 md:col-span-1">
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

                  <div className="col-span-1">
                    <label
                      htmlFor="admin-code-role"
                      className="block text-[11px] font-semibold text-sanctuary-muted mb-1"
                    >
                      Role
                    </label>
                    <select
                      id="admin-code-role"
                      value={codeRole}
                      onChange={(e) => {
                        const nextRole = e.target.value === 'admin' ? 'admin' : 'member';
                        setCodeRole(nextRole);
                        if (nextRole === 'admin') {
                          setCodeMaxUses(1);
                          setCodeDurationDays('0');
                        } else if (codeDurationDays === '0') {
                          setCodeDurationDays('3');
                        }
                      }}
                      className="w-full rounded-xl border border-sanctuary-mist bg-white px-2.5 py-2 text-xs font-semibold text-sanctuary-deep cursor-pointer"
                    >
                      <option value="member">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>

                  <div className="col-span-1">
                    <label
                      htmlFor="admin-code-uses"
                      className="block text-[11px] font-semibold text-sanctuary-muted mb-1"
                    >
                      Max Uses
                    </label>
                    <select
                      id="admin-code-uses"
                      value={codeRole === 'admin' ? 1 : codeMaxUses}
                      disabled={codeRole === 'admin'}
                      onChange={(e) => setCodeMaxUses(Number(e.target.value) || 1)}
                      className="w-full rounded-xl border border-sanctuary-mist bg-white px-2.5 py-2 text-xs font-semibold text-sanctuary-deep cursor-pointer disabled:bg-sanctuary-paper disabled:text-sanctuary-subtle"
                    >
                      <option value={1}>1 use</option>
                      <option value={5}>5 uses</option>
                      <option value={10}>10 uses</option>
                      <option value={25}>25 uses</option>
                      <option value={50}>50 uses</option>
                    </select>
                  </div>

                  <div className="col-span-1">
                    <label
                      htmlFor="admin-code-days"
                      className="block text-[11px] font-semibold text-sanctuary-muted mb-1"
                      title="Number of days account works on Pro before moving to Free Plan (10 inputs/day)"
                    >
                      N-Days
                    </label>
                    <input
                      id="admin-code-days"
                      type="number"
                      min={0}
                      max={365}
                      inputMode="numeric"
                      value={codeDurationDays}
                      placeholder={codeRole === 'admin' ? '0' : '3'}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '');
                        if (raw === '') {
                          setCodeDurationDays('');
                          return;
                        }
                        setCodeDurationDays(String(Math.min(365, Number(raw))));
                      }}
                      title="Days before moving to Free Plan (0 = Free Plan directly)"
                      className="w-full rounded-xl border border-sanctuary-mist bg-white px-2.5 py-2 text-xs font-semibold tabular-nums text-sanctuary-deep"
                    />
                  </div>

                  <div className="col-span-1">
                    <button
                      type="submit"
                      disabled={creatingCode}
                      className="w-full min-h-[34px] inline-flex items-center justify-center gap-1 rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{creatingCode ? '...' : 'Create'}</span>
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-sanctuary-subtle">
                  N-Days determines how many days Pro access works before moving to the Free plan (10 inputs/day). Enter 0 for immediate Free plan.
                </p>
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
                    const keyDays =
                      typeof item.durationDays === 'number'
                        ? item.durationDays
                        : item.code === TRIAL_3DAY_ACTIVATION_CODE
                        ? 3
                        : null;
                    const statusLabel = !item.active
                      ? 'Revoked'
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
                            {item.grantsRole !== 'admin' && typeof keyDays === 'number' && keyDays > 0 && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300/70">
                                {keyDays}-Day Trial
                              </span>
                            )}
                            {item.grantsRole !== 'admin' && keyDays === 0 && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-sanctuary-tint text-sanctuary-pine border border-sanctuary-border">
                                Free Plan
                              </span>
                            )}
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
                                  ? 'bg-rose-100 text-rose-700'
                                  : exhausted
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          <p className="text-xs text-sanctuary-muted mt-1">
                            {item.label || 'Member Invite'} ·{' '}
                            {item.grantsRole !== 'admin' && typeof keyDays === 'number' && (
                              <>
                                <span className="font-medium text-sanctuary-deep">
                                  {keyDays > 0
                                    ? `${keyDays} ${keyDays === 1 ? 'day' : 'days'} → Free`
                                    : 'Free plan (10/day)'}
                                </span>{' '}
                                ·{' '}
                              </>
                            )}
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
                              onClick={() => {
                                setCodeError(null);
                                void onDeleteActivationCode(item.code).catch((err) => {
                                  setCodeError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Could not delete activation key.'
                                  );
                                });
                              }}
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
            </div>
          )}
        </section>
      )}

      {/* ── 5. SAFETY, ACCOUNT & PRIVACY (DROPDOWN, WITHOUT TRUSTED CONTACT) ── */}
      <section className="rounded-2xl bg-white border border-sanctuary-border overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('safety')}
          aria-expanded={openSections.safety}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sanctuary-paper/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-sanctuary-paper border border-sanctuary-border text-sanctuary-pine flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-sanctuary-deep">Safety &amp; Privacy</p>
              <p className="text-xs text-sanctuary-muted truncate">
                {db.settings.memoryEnabled ? 'Memory On' : 'Memory Off'} ·{' '}
                {!vaultUnlocked
                  ? 'Vault Locked'
                  : vaultMode === 'passphrase'
                  ? 'Passphrase Protected'
                  : 'Auto Encrypted'}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-sanctuary-muted shrink-0 transition-transform duration-200 ${
              openSections.safety ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.safety && (
          <div className="px-5 pb-5 pt-3 border-t border-sanctuary-divider space-y-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-sanctuary-muted">
            Privacy vault, cloud sync, backups, and support notices.
          </p>
          {onOpenCrisisSupport && (
            <button
              type="button"
              onClick={onOpenCrisisSupport}
              className="text-xs font-semibold text-sanctuary-amber-dark hover:underline cursor-pointer shrink-0"
            >
              Open 24/7 Support Card
            </button>
          )}
        </div>

        {/* Non-Medical Companion Notice */}
        <div className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border px-4 py-3 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-sanctuary-amber shrink-0 mt-0.5" />
          <p className="text-xs text-sanctuary-muted leading-relaxed">
            <strong className="font-semibold text-sanctuary-deep">Companion Notice:</strong> {"ANBU'DEN"} is an AI companion for everyday motivation, reflection, and daily rhythm — not a licensed therapist, doctor, or emergency service.
          </p>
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

        {/* What Anbu Knows About Me (Living User Brain + Deduplicated Micro-Memories) */}
        <WhatAnbuKnowsSection
          persona={db.userPersona}
          memories={db.memories}
          memoryEnabled={db.settings.memoryEnabled}
          onReplaceUserPersona={onReplaceUserPersona}
          onAddMemory={onAddMemory}
          onUpdateMemory={onUpdateMemory}
          onDeleteMemory={onDeleteMemory}
        />

        {/* Zero-Knowledge Privacy Vault & Recovery */}
        <div className="pt-4 border-t border-sanctuary-divider space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <p className="text-sm font-semibold text-sanctuary-deep flex items-center gap-1.5 flex-wrap">
                <Lock className="w-4 h-4 text-sanctuary-pine" />
                <span>Private Vault Encryption</span>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    !vaultUnlocked
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : vaultMode === 'passphrase'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-sanctuary-tint text-sanctuary-deep border-sanctuary-border'
                  }`}
                >
                  {!vaultUnlocked
                    ? 'Locked · Passphrase Needed'
                    : vaultMode === 'passphrase'
                    ? 'Passphrase Protected'
                    : 'Auto Encrypted'}
                </span>
              </p>
              <p className="text-xs text-sanctuary-subtle mt-0.5 leading-relaxed">
                Private Quick Notes, Story chapters, Win Wall entries, and What Anbu Remembers are encrypted on your device before saving to browser storage or cloud sync.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {vaultUnlocked && vaultMode === 'passphrase' && onLockPrivacyVault && (
                <button
                  type="button"
                  onClick={onLockPrivacyVault}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint px-3 py-1.5 text-xs font-semibold text-sanctuary-deep cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-sanctuary-pine" />
                  <span>Lock Now</span>
                </button>
              )}
              {vaultUnlocked && onConfigurePrivacyPassphrase && (
                <button
                  type="button"
                  onClick={() => {
                    setVaultError(null);
                    setShowPassSetup((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover px-3.5 py-2 text-xs font-semibold text-sanctuary-light cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {showPassSetup
                      ? 'Cancel'
                      : vaultMode === 'passphrase'
                      ? 'Change Passphrase'
                      : 'Set Privacy Passphrase'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {!vaultUnlocked && onUnlockPrivacyVault && (
            <form
              onSubmit={(e) => void handleUnlockVaultSubmit(e)}
              className="rounded-2xl bg-amber-50/70 border border-amber-200 p-3.5 space-y-2.5"
            >
              <p className="text-xs font-medium text-amber-950">
                Enter your Privacy Passphrase to unlock encrypted notes, chapters, wins, and memories for this session. Your passphrase never leaves your browser.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={vaultUnlockInput}
                  onChange={(e) => setVaultUnlockInput(e.target.value)}
                  placeholder="Enter your Privacy Passphrase"
                  autoComplete="current-password"
                  className="flex-1 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-sanctuary-deep"
                />
                <button
                  type="submit"
                  disabled={vaultBusy}
                  className="rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {vaultBusy ? 'Unlocking…' : 'Unlock Vault'}
                </button>
              </div>
            </form>
          )}

          {showPassSetup && vaultUnlocked && onConfigurePrivacyPassphrase && (
            <form
              onSubmit={(e) => void handleSavePrivacyPassphrase(e)}
              className="rounded-2xl bg-sanctuary-paper border border-sanctuary-border p-4 space-y-3"
            >
              <p className="text-xs text-sanctuary-deep font-medium leading-relaxed">
                Setting a Privacy Passphrase means only you can decrypt your cloud reflections across devices. Keep a backup export safe — forgotten passphrases cannot be recovered by admins.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="password"
                  value={vaultPassInput}
                  onChange={(e) => setVaultPassInput(e.target.value)}
                  placeholder="New passphrase (min 8 chars)"
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-sanctuary-mist bg-white px-3 py-2 text-xs text-sanctuary-deep"
                />
                <input
                  type="password"
                  value={vaultConfirmInput}
                  onChange={(e) => setVaultConfirmInput(e.target.value)}
                  placeholder="Confirm passphrase"
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-sanctuary-mist bg-white px-3 py-2 text-xs text-sanctuary-deep"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={vaultBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{vaultBusy ? 'Encrypting…' : 'Lock & Re-Encrypt Vault'}</span>
                </button>
              </div>
            </form>
          )}

          {vaultNotice && (
            <p className="text-xs font-semibold text-sanctuary-pine">{vaultNotice}</p>
          )}
          {vaultError && (
            <p className="text-xs font-semibold text-crisis-red">{vaultError}</p>
          )}
        </div>

        {/* 1-Click Export Data */}
        <div className="pt-4 border-t border-sanctuary-divider space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-sanctuary-deep flex items-center gap-1.5">
                <Download className="w-4 h-4 text-sanctuary-pine" />
                <span>Recovery &amp; Decrypted Backup</span>
              </p>
              <p className="text-xs text-sanctuary-subtle">
                Download a decrypted copy of your pillars, stories, notes, Win Wall, and memories for safe keeping.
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
          </div>
        )}
      </section>
    </div>
  );
};
