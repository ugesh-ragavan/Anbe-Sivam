import React from 'react';
import {
  ShieldCheck,
  PhoneCall,
  MessageSquare,
  ExternalLink,
  HeartHandshake,
  Globe,
  ShieldAlert,
} from 'lucide-react';
import type { CountryCode } from '../types';
import { CRISIS_DIRECTORIES } from '../services/crisisController';

export interface HelpSafetyPageProps {
  countryCode: CountryCode;
  onChangeCountry: (code: CountryCode) => void;
  onOpenCrisisOverlay: () => void;
}

export const HelpSafetyPage: React.FC<HelpSafetyPageProps> = ({
  countryCode,
  onChangeCountry,
  onOpenCrisisOverlay,
}) => {
  const dir = CRISIS_DIRECTORIES[countryCode] || CRISIS_DIRECTORIES.INTL;

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 lg:p-8 bg-sanctuary-paper text-sanctuary-ink">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-sanctuary-ink">
              Help, AI Disclosure &amp; Crisis Resources
            </h1>
            <p className="mt-1 text-sm text-sanctuary-muted">
              Clear boundaries, how Anbe - SIVAM works, and immediate human support options near you.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCrisisOverlay}
            className="inline-flex items-center gap-1.5 rounded-xl bg-crisis-red text-white px-4 py-2.5 text-xs font-bold hover:opacity-95 transition cursor-pointer self-start"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Open urgent crisis help</span>
          </button>
        </header>

        {/* Clear AI Disclosure */}
        <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-sanctuary-ink flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sanctuary-pine" />
            <span>Important AI Disclosure &amp; Safety Boundaries</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-sanctuary-muted leading-relaxed">
            <div className="rounded-2xl bg-sanctuary-paper/65 border border-sanctuary-border p-4 space-y-1.5">
              <p className="font-bold text-sanctuary-ink">What SIVAM can support</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>AI emotional support and guided self-help for everyday emotional difficulty.</li>
                <li>Naming feelings, reflecting accurately, asking one useful question, and choosing one small next step.</li>
                <li>Optional mood check-ins, private journaling with gentle follow-up questions, and 8 structured coping practices.</li>
                <li>A factual personal timeline built strictly from your own recorded entries—never an AI diagnosis.</li>
              </ul>
            </div>

            <div className="rounded-2xl bg-sanctuary-paper/65 border border-sanctuary-border p-4 space-y-1.5">
              <p className="font-bold text-sanctuary-ink">What SIVAM is NOT</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Not an autonomous therapist, doctor, psychiatrist, crisis counsellor, emergency service, diagnostician, or medication advisor.</li>
                <li>Never diagnoses conditions, gives medication advice, or makes medical treatment claims.</li>
                <li>Never promises crisis rescue; a separate safety controller stops normal chat if immediate danger is detected.</li>
                <li>Adults-only (18+) companion with no forced account creation, streaks, or subscriptions.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Two Modes Guide */}
        <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-sanctuary-ink flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-sanctuary-pine" />
            <span>How to Use Reflect Mode &amp; Practice Mode</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm text-sanctuary-muted leading-relaxed">
            <div>
              <p className="font-bold text-sanctuary-ink">Reflect Mode</p>
              <p className="mt-1">
                Built for unhurried listening and self-understanding. Anbe - SIVAM reflects back what you share and asks permission before offering suggestions or exercises. You can also say “log my mood as anxious, 7 out of 10” or “save that to my journal”.
              </p>
            </div>
            <div>
              <p className="font-bold text-sanctuary-ink">Practice Mode</p>
              <p className="mt-1">
                Built for action using 8 structured, clinician-reviewed coping exercises—Grounding, 4-4-6 Breathing with a live visual pacer, Mindfulness, Thought Reframing, Self-Compassion, Calm Problem Solving, Sleep Wind-Down, and One-Small-Step Planning.
              </p>
            </div>
          </div>
        </section>

        {/* Location-Based Crisis Directory */}
        <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-sanctuary-ink flex items-center gap-2">
                <Globe className="w-4 h-4 text-sanctuary-pine" />
                <span>Location-Based Emergency &amp; Crisis Helplines</span>
              </h2>
              <p className="text-xs text-sanctuary-muted mt-0.5">
                Emergency services in {dir.countryName}: <strong className="text-crisis-red tabular-nums">{dir.emergencyNumber}</strong>
              </p>
            </div>

            <select
              value={countryCode}
              onChange={(e) => onChangeCountry(e.target.value as CountryCode)}
              aria-label="Select country for crisis helplines"
              className="rounded-xl border border-sanctuary-border bg-sanctuary-paper px-3.5 py-2 text-xs font-semibold text-sanctuary-ink"
            >
              {Object.values(CRISIS_DIRECTORIES).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.countryName} (Emergency: {c.emergencyNumber})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {dir.helplines.map((line) => (
              <div
                key={line.name}
                className="rounded-2xl bg-sanctuary-paper/60 border border-sanctuary-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-sanctuary-ink">{line.name}</p>
                  <p className="text-xs font-medium text-sanctuary-pine mt-0.5">{line.hours}</p>
                  <p className="text-xs text-sanctuary-muted mt-1">{line.description}</p>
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
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sanctuary-border bg-white px-3 py-2 text-xs font-semibold text-sanctuary-ink hover:bg-sanctuary-dew/50 transition"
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
                      className="inline-flex items-center gap-1 rounded-xl border border-sanctuary-border bg-white px-3 py-2 text-xs font-semibold text-sanctuary-pine hover:bg-sanctuary-dew/50 transition"
                    >
                      <span>Website</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
