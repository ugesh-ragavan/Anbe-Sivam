import React, { useEffect, useState } from 'react';
import { Check, Crown, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { BillingCycle, UserBillingSubscription } from '../types';
import {
  createRazorpaySubscriptionApi,
  loadRazorpayCheckoutScript,
  verifyRazorpayPaymentApi,
  type BillingReadinessFlags,
} from '../services/billingClient';

interface RazorpayHandlerResponse {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
}

interface RazorpayConstructor {
  new (options: {
    key: string;
    subscription_id: string;
    name: string;
    description: string;
    prefill?: { name?: string; email?: string };
    theme?: { color?: string };
    modal?: { ondismiss?: () => void };
    handler: (response: RazorpayHandlerResponse) => void;
  }): {
    open: () => void;
    on?: (event: string, cb: (resp: { error?: { description?: string } }) => void) => void;
  };
}

export interface ProUpgradeModalProps {
  open: boolean;
  reason?: string | null;
  subscription: UserBillingSubscription;
  billingReady?: BillingReadinessFlags | null;
  userName?: string;
  userEmail?: string;
  onClose: () => void;
  onSubscribed: (nextSubscription: UserBillingSubscription) => void;
}

const PRO_BENEFITS = [
  'Unlimited daily text & Start Voice conversations with Anbu',
  'Unlimited Live Voice + "Show Anbu" camera & photos',
  'Kid Mode with Tamil/English rhymes & parent missions',
  'Unlimited Life Pillars & Active Quests',
  'Auto-woven Daily Stories, Weekly Highlights & Win Wall sync',
];

export const ProUpgradeModal: React.FC<ProUpgradeModalProps> = ({
  open,
  reason,
  subscription,
  billingReady,
  userName,
  userEmail,
  onClose,
  onSubscribed,
}) => {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setCycle('monthly');
    }
  }, [open]);

  if (!open) return null;

  const hasUsedTrial = Boolean(subscription?.hasUsedTrial);

  const handleStartCheckout = async () => {
    setError(null);
    setBusy(true);
    try {
      const [created, scriptLoaded] = await Promise.all([
        createRazorpaySubscriptionApi(cycle),
        loadRazorpayCheckoutScript(),
      ]);

      const RazorpayCtor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!scriptLoaded || !RazorpayCtor) {
        throw new Error(
          'Could not load Razorpay Checkout right now. Please check your connection or ad-blocker and retry.'
        );
      }

      const rzp = new RazorpayCtor({
        key: created.keyId,
        subscription_id: created.subscriptionId,
        name: "ANBU'DEN Pro",
        description:
          cycle === 'yearly'
            ? created.hasUsedTrial
              ? "ANBU'DEN Pro Yearly (₹1,499/yr)"
              : '7-Day Free Trial · Then ₹1,499/year'
            : created.hasUsedTrial
            ? "ANBU'DEN Pro Monthly (₹199/mo)"
            : '7-Day Free Trial · Then ₹199/month',
        prefill: {
          name: userName || undefined,
          email: userEmail || undefined,
        },
        theme: { color: '#1E5B63' },
        modal: {
          ondismiss: () => {
            setBusy(false);
          },
        },
        handler: (response: RazorpayHandlerResponse) => {
          void (async () => {
            try {
              setBusy(true);
              const verified = await verifyRazorpayPaymentApi({
                ...response,
                billingCycle: cycle,
              });
              onSubscribed(verified.subscription);
              onClose();
            } catch (verifyErr) {
              setError(
                verifyErr instanceof Error
                  ? verifyErr.message
                  : 'Payment completed, waiting for webhook verification. Please wait a moment.'
              );
            } finally {
              setBusy(false);
            }
          })();
        },
      });

      rzp.on?.('payment.failed', (resp) => {
        setBusy(false);
        setError(resp?.error?.description || 'Payment did not complete. Please try again.');
      });

      rzp.open();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : 'Unable to start checkout right now.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-upgrade-modal-title"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-sanctuary-paper border border-sanctuary-border shadow-2xl overflow-hidden text-sanctuary-deep">
        <div className="bg-sanctuary-deep text-sanctuary-light px-6 py-5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-200 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-200">
                {"ANBU'DEN Pro"}
              </p>
              <h2 id="pro-upgrade-modal-title" className="text-lg sm:text-xl font-bold mt-0.5">
                {hasUsedTrial ? "Upgrade to ANBU'DEN Pro" : 'Start Your 7-Day Free Trial'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="p-1.5 rounded-xl text-sanctuary-mist hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {reason && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-semibold text-amber-950 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{reason}</span>
            </div>
          )}

          {/* Billing Cycle Selector */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                cycle === 'monthly'
                  ? 'border-sanctuary-pine bg-white ring-2 ring-sanctuary-pine/20 shadow-xs'
                  : 'border-sanctuary-border bg-white/60 hover:bg-white'
              }`}
            >
              <p className="text-xs font-semibold text-sanctuary-muted">Monthly</p>
              <p className="text-lg font-extrabold text-sanctuary-deep mt-0.5">
                ₹199<span className="text-xs font-medium text-sanctuary-muted">/mo</span>
              </p>
              <p className="text-[11px] text-sanctuary-subtle mt-1">Flexible monthly access</p>
            </button>

            <button
              type="button"
              disabled
              aria-disabled="true"
              className="relative rounded-2xl border border-sanctuary-border bg-sanctuary-paper/60 p-3.5 text-left opacity-60 cursor-not-allowed"
            >
              <span className="inline-block rounded-md bg-sanctuary-border/80 text-sanctuary-muted text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 mb-1">
                Coming Soon
              </span>
              <p className="text-xs font-semibold text-sanctuary-muted">Yearly</p>
              <p className="text-lg font-extrabold text-sanctuary-muted mt-0.5">
                ₹1,499<span className="text-xs font-medium text-sanctuary-subtle">/yr</span>
              </p>
              <p className="text-[11px] text-sanctuary-subtle mt-0.5">Temporarily unavailable</p>
            </button>
          </div>

          <ul className="space-y-2">
            {PRO_BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-sanctuary-deep">
                <Check className="w-4 h-4 text-sanctuary-pine shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl bg-sanctuary-tint/70 border border-sanctuary-border px-4 py-3 text-xs text-sanctuary-deep flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-sanctuary-pine shrink-0 mt-0.5" />
            <span>
              {hasUsedTrial
                ? 'Secure checkout powered by Razorpay. Cancel anytime in 1 click from Settings. Free plan includes 10 conversations/day (text or Start Voice).'
                : '7 days free, cancel anytime in 1 click before trial ends. Free plan includes 10 conversations/day (text or Start Voice). Secured by Razorpay.'}
            </span>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartCheckout()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-5 py-3 text-sm font-bold transition cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Opening Razorpay...</span>
                </>
              ) : (
                <>
                  <Crown className="w-4 h-4 text-amber-300" />
                  <span>
                    {hasUsedTrial
                      ? `Continue with ${cycle === 'yearly' ? '₹1,499/yr' : '₹199/mo'}`
                      : 'Start 7-Day Free Trial'}
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-2xl border border-sanctuary-border bg-white hover:bg-sanctuary-paper px-4 py-3 text-xs font-semibold text-sanctuary-muted transition cursor-pointer"
            >
              Stay on Free
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
