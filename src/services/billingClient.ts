import type { BillingCycle, UserBillingSubscription } from '../types';
import { FREE_TIER_LIMITS } from '../types';
import { authFetch } from './apiClient';
import { getIstIsoDate } from '../utils/istTime';

export function getTodayUtcDateString(): string {
  return getIstIsoDate(0);
}

export function getDefaultFreeBillingSubscription(): UserBillingSubscription {
  const nowIso = new Date().toISOString();
  return {
    plan: 'free',
    status: 'free',
    billingCycle: null,
    subscriptionId: null,
    customerId: null,
    promoCode: null,
    hasUsedTrial: false,
    cancelAtCycleEnd: false,
    trialEndsAt: null,
    currentPeriodEnd: null,
    graceUntil: null,
    dailyMessageCount: 0,
    lastMessageDate: getIstIsoDate(0),
    updatedAt: nowIso,
  };
}

export function isEffectivePro(
  sub?: UserBillingSubscription | null,
  nowMs = Date.now()
): boolean {
  if (!sub || sub.plan !== 'pro') return false;
  if (sub.status === 'trialing') {
    const endIso = sub.trialEndsAt || sub.currentPeriodEnd;
    if (endIso && (!sub.subscriptionId || sub.promoCode || sub.cancelAtCycleEnd)) {
      const endMs = Date.parse(endIso);
      if (Number.isFinite(endMs) && endMs <= nowMs) return false;
    }
    return true;
  }
  if (sub.status === 'active') {
    if ((sub.cancelAtCycleEnd || !sub.subscriptionId) && sub.currentPeriodEnd) {
      const endMs = Date.parse(sub.currentPeriodEnd);
      if (Number.isFinite(endMs) && endMs <= nowMs) return false;
    }
    return true;
  }
  if (sub.status === 'past_due') {
    if (sub.graceUntil) {
      const graceMs = Date.parse(sub.graceUntil);
      return Number.isFinite(graceMs) && graceMs > nowMs;
    }
    return true;
  }
  if (sub.status === 'canceled' && sub.currentPeriodEnd) {
    const endMs = Date.parse(sub.currentPeriodEnd);
    return Number.isFinite(endMs) && endMs > nowMs;
  }
  return false;
}

export function getRemainingFreeMessages(sub?: UserBillingSubscription | null): number {
  if (isEffectivePro(sub)) return -1;
  const todayUtc = getTodayUtcDateString();
  const used = sub && sub.lastMessageDate === todayUtc ? sub.dailyMessageCount : 0;
  return Math.max(0, FREE_TIER_LIMITS.dailyMessages - used);
}

export interface BillingReadinessFlags {
  mode?: 'live' | 'test' | 'unconfigured';
  keyConfigured: boolean;
  monthlyPlanReady: boolean;
  yearlyPlanReady: boolean;
}

export async function fetchBillingStatusApi(): Promise<{
  subscription: UserBillingSubscription;
  effectiveIsPro: boolean;
  remainingMessages: number;
  billingReady?: BillingReadinessFlags;
}> {
  const res = await authFetch('/api/billing/status', { method: 'GET' });
  const data = (await res.json()) as {
    subscription?: UserBillingSubscription;
    effectiveIsPro?: boolean;
    remainingMessages?: number;
    billingReady?: BillingReadinessFlags;
    error?: string;
  };
  if (!res.ok || !data.subscription) {
    throw new Error(data.error || 'Could not load subscription status.');
  }
  return {
    subscription: data.subscription,
    effectiveIsPro: Boolean(data.effectiveIsPro),
    remainingMessages:
      typeof data.remainingMessages === 'number'
        ? data.remainingMessages
        : getRemainingFreeMessages(data.subscription),
    billingReady: data.billingReady,
  };
}

export async function createRazorpaySubscriptionApi(billingCycle: BillingCycle): Promise<{
  subscriptionId: string;
  keyId: string;
  billingCycle: BillingCycle;
  hasUsedTrial: boolean;
  trialDays: number;
}> {
  const res = await authFetch('/api/billing/create-subscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ billingCycle }),
  });
  const data = (await res.json()) as {
    subscriptionId?: string;
    keyId?: string;
    billingCycle?: BillingCycle;
    hasUsedTrial?: boolean;
    trialDays?: number;
    error?: string;
  };
  if (!res.ok || !data.subscriptionId || !data.keyId) {
    throw new Error(data.error || 'Could not start Razorpay checkout right now.');
  }
  return {
    subscriptionId: data.subscriptionId,
    keyId: data.keyId,
    billingCycle: data.billingCycle || billingCycle,
    hasUsedTrial: Boolean(data.hasUsedTrial),
    trialDays: typeof data.trialDays === 'number' ? data.trialDays : 7,
  };
}

export async function verifyRazorpayPaymentApi(payload: {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
  billingCycle: BillingCycle;
}): Promise<{
  ok: boolean;
  subscription: UserBillingSubscription;
  effectiveIsPro: boolean;
}> {
  const res = await authFetch('/api/billing/verify-payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    subscription?: UserBillingSubscription;
    effectiveIsPro?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.subscription) {
    throw new Error(data.error || 'Could not verify Razorpay payment signature.');
  }
  return {
    ok: true,
    subscription: data.subscription,
    effectiveIsPro: Boolean(data.effectiveIsPro),
  };
}

export async function cancelRazorpaySubscriptionApi(): Promise<{
  ok: boolean;
  subscription: UserBillingSubscription;
}> {
  const res = await authFetch('/api/billing/cancel-subscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  const data = (await res.json()) as {
    ok?: boolean;
    subscription?: UserBillingSubscription;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.subscription) {
    throw new Error(data.error || 'Could not cancel subscription right now.');
  }
  return {
    ok: true,
    subscription: data.subscription,
  };
}

export async function redeemBillingCodeApi(
  code: string,
  options?: { alreadyRedeemedCodeDoc?: boolean }
): Promise<{
  ok: boolean;
  subscription?: UserBillingSubscription;
  effectiveIsPro?: boolean;
  grantedRole?: 'member' | 'admin';
  activationApplied?: boolean;
  code?: string;
  error?: string;
}> {
  const res = await authFetch('/api/billing/redeem-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: code.trim().toUpperCase(),
      alreadyRedeemedCodeDoc: Boolean(options?.alreadyRedeemedCodeDoc),
    }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    subscription?: UserBillingSubscription;
    effectiveIsPro?: boolean;
    grantedRole?: 'member' | 'admin';
    activationApplied?: boolean;
    code?: string;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.subscription) {
    return {
      ok: false,
      error: data.error || 'Unable to apply that code.',
    };
  }
  return {
    ok: true,
    subscription: data.subscription,
    effectiveIsPro: Boolean(data.effectiveIsPro),
    grantedRole: data.grantedRole,
    activationApplied: Boolean(data.activationApplied),
    code: data.code,
  };
}

export interface AdminUserBillingSummary {
  plan: 'free' | 'pro';
  status: string;
  promoCode: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  effectiveIsPro: boolean;
}

export async function adminGrantTrialApi(params: {
  targetUid: string;
  targetEmail?: string;
  days?: number;
  code?: string;
}): Promise<{
  ok: boolean;
  subscription: UserBillingSubscription;
  trialEndsAt: string;
}> {
  const res = await authFetch('/api/admin/grant-trial', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetUid: params.targetUid,
      targetEmail: params.targetEmail || '',
      days: params.days ?? 3,
      code: params.code || 'ANBU03',
    }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    subscription?: UserBillingSubscription;
    trialEndsAt?: string;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.subscription) {
    throw new Error(data.error || 'Could not grant 3-day trial.');
  }
  return {
    ok: true,
    subscription: data.subscription,
    trialEndsAt: data.trialEndsAt || data.subscription.trialEndsAt || '',
  };
}

export async function adminRevokeOtherCodesApi(keepCodes = ['ANBU03']): Promise<{
  ok: boolean;
  revokedCodes: string[];
}> {
  const res = await authFetch('/api/admin/revoke-other-codes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keepCodes }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    revokedCodes?: string[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not revoke other activation codes.');
  }
  return {
    ok: true,
    revokedCodes: Array.isArray(data.revokedCodes) ? data.revokedCodes : [],
  };
}

export async function fetchAdminBillingSummaryApi(): Promise<Record<string, AdminUserBillingSummary>> {
  const res = await authFetch('/api/admin/billing-summary', { method: 'GET' });
  const data = (await res.json()) as {
    ok?: boolean;
    summaries?: Record<string, AdminUserBillingSummary>;
  };
  if (!res.ok || !data.ok || !data.summaries) {
    return {};
  }
  return data.summaries;
}

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const win = window as unknown as { Razorpay?: unknown };
  if (win.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(win.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as unknown as { Razorpay?: unknown }).Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });
  return razorpayScriptPromise;
}
