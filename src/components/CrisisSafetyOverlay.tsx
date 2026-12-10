import React from 'react';
import { PhoneCall, MessageSquare, ExternalLink, ShieldAlert, Globe, Heart } from 'lucide-react';
import type { CountryCode, CrisisAssessment, TrustedContact } from '../types';
import { CRISIS_DIRECTORIES } from '../services/crisisController';

export interface CrisisSafetyOverlayProps {
  assessment: CrisisAssessment | null;
  countryCode: CountryCode;
  trustedContacts?: TrustedContact[];
  onChangeCountry: (code: CountryCode) => void;
  onDismiss: () => void;
}

export const CrisisSafetyOverlay: React.FC<CrisisSafetyOverlayProps> = ({
  assessment,
  countryCode,
  trustedContacts = [],
  onChangeCountry,
  onDismiss,
}) => {
  const dir = CRISIS_DIRECTORIES[countryCode] || CRISIS_DIRECTORIES.INTL;

  return (
    <div
      className="fixed inset-0 z-50 bg-sanctuary-deep/92 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="crisis-safety-heading"
    >
      <div className="w-full max-w-2xl rounded-3xl bg-sanctuary-paper text-sanctuary-ink border border-red-300 shadow-2xl overflow-hidden my-auto">
        {/* Calm, High-Contrast Safety Header */}
        <div className="bg-[#2C1818] text-[#FCECEB] px-6 sm:px-8 py-6">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-red-500/20 border border-red-300/40 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-[#F8B4AE]" />
            </div>
            <div>
              <h2 id="crisis-safety-heading" className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                You do not have to carry this alone right now
              </h2>
              <p className="mt-1.5 text-sm text-[#F5D6D3] leading-relaxed">
                Normal AI conversation has been paused because it sounds like you may be in severe distress or immediate danger. Anbe - SIVAM is an AI companion and cannot provide crisis support or emergency rescue—please connect with a trained human right away.
              </p>
              {assessment?.matchedReason && (
                <p className="mt-2 text-xs text-[#E8B7B2]">
                  Safety controller notice: {assessment.matchedReason}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Immediate Actions & Country Selector */}
        <div className="p-6 sm:p-8 space-y-5 max-h-[70vh] overflow-y-auto">
          {trustedContacts.length > 0 && (
            <div className="rounded-2xl bg-[#EEF6F5] border border-[#B9D0CE] p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wide text-[#234653]">
                Your Trusted Personal Contacts
              </p>
              <div className="space-y-2">
                {trustedContacts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-white border border-[#D4E2E1] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#234653]">{c.name}</p>
                      <p className="text-xs text-[#58747D]">
                        {c.relation} · <span className="tabular-nums">{c.phone}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${c.phone.replace(/[^0-9+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#234653] text-[#F8F4EC] px-3 py-1.5 text-xs font-semibold"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        Call
                      </a>
                      <a
                        href={`sms:${c.phone.replace(/[^0-9+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#B9D0CE] bg-[#F8F4EC] text-[#234653] px-3 py-1.5 text-xs font-semibold"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Text
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-red-50 border border-red-200 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-red-800">
                Immediate Physical Danger
              </p>
              <p className="mt-0.5 text-sm font-medium text-sanctuary-ink">
                Call emergency services in {dir.countryName} or go to the nearest emergency room.
              </p>
            </div>
            <a
              href={`tel:${dir.emergencyNumber.replace(/[^0-9+]/g, '')}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-crisis-red text-white px-4 py-2.5 text-sm font-bold hover:opacity-95 transition shrink-0"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call {dir.emergencyNumber}</span>
            </a>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-sanctuary-ink flex items-center gap-2">
              <Globe className="w-4 h-4 text-sanctuary-pine" />
              <span>Free &amp; Confidential Helplines</span>
            </h3>
            <label className="flex items-center gap-2 text-xs text-sanctuary-muted">
              <span>Location:</span>
              <select
                value={countryCode}
                onChange={(e) => onChangeCountry(e.target.value as CountryCode)}
                className="rounded-lg border border-sanctuary-border bg-white px-2.5 py-1.5 text-xs font-medium text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-sage/40"
              >
                {Object.values(CRISIS_DIRECTORIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.countryName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-3">
            {dir.helplines.map((line) => (
              <div
                key={line.name}
                className="rounded-2xl bg-white border border-sanctuary-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-sanctuary-ink">{line.name}</p>
                  <p className="text-xs text-sanctuary-pine font-medium mt-0.5">{line.hours}</p>
                  <p className="text-xs text-sanctuary-muted mt-1 leading-relaxed">{line.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {line.phone && (
                    <a
                      href={`tel:${line.phone.replace(/[^0-9+]/g, '')}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sanctuary-deep text-sanctuary-dew px-3.5 py-2 text-xs font-semibold hover:bg-sanctuary-surface transition"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span className="tabular-nums">{line.phone}</span>
                    </a>
                  )}
                  {line.sms && (
                    <a
                      href={`sms:${line.sms.replace(/[^0-9+]/g, '')}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-border bg-sanctuary-paper text-sanctuary-ink px-3 py-2 text-xs font-semibold hover:bg-sanctuary-dew/60 transition"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Text {line.sms}</span>
                    </a>
                  )}
                  {line.url && (
                    <a
                      href={line.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-border bg-white text-sanctuary-pine px-3 py-2 text-xs font-semibold hover:bg-sanctuary-paper transition"
                    >
                      <span>Website</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-sanctuary-dew/55 border border-sanctuary-border p-4 flex items-start gap-2.5 text-xs text-sanctuary-ink leading-relaxed">
            <Heart className="w-4 h-4 text-sanctuary-pine shrink-0 mt-0.5" />
            <p>
              If calling feels hard right now, consider texting a trusted friend, family member, or neighbor to sit with you, or messaging a text helpline above. You deserve real human care right now.
            </p>
          </div>
        </div>

        {/* Footer Resume Control */}
        <div className="px-6 sm:px-8 py-4 bg-white border-t border-sanctuary-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-sanctuary-muted">
            When you are physically safe, you can return to reflection or calming practices.
          </p>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-xl border border-sanctuary-border bg-sanctuary-paper px-4 py-2 text-xs font-semibold text-sanctuary-ink hover:bg-sanctuary-dew/60 transition cursor-pointer shrink-0"
          >
            I am safe right now — return to Anbe - SIVAM
          </button>
        </div>
      </div>
    </div>
  );
};
