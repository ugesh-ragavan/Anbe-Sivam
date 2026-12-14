import React, { useMemo, useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';

export interface ParentExitGateModalProps {
  open: boolean;
  childName?: string;
  parentExitPin?: string;
  onConfirmExit: () => void;
  onCancel: () => void;
}

export const ParentExitGateModal: React.FC<ParentExitGateModalProps> = ({
  open,
  childName,
  parentExitPin = '',
  onConfirmExit,
  onCancel,
}) => {
  const cleanPin = parentExitPin.replace(/[^0-9]/g, '').slice(0, 4);
  const usePin = cleanPin.length === 4;

  const challenge = useMemo(() => {
    const a = 4 + Math.floor(Math.random() * 5); // 4..8
    const b = 3 + Math.floor(Math.random() * 5); // 3..7
    return { a, b, answer: a + b };
  }, [open]);

  const [step, setStep] = useState<1 | 2>(1);
  const [inputVal, setInputVal] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setStep(1);
    setInputVal('');
    setErrorMsg(null);
    onCancel();
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputVal.trim();
    if (usePin) {
      if (trimmed === cleanPin) {
        setStep(1);
        setInputVal('');
        setErrorMsg(null);
        onConfirmExit();
      } else {
        setErrorMsg('That PIN did not match. Try again.');
      }
      return;
    }

    if (Number(trimmed) === challenge.answer) {
      setStep(1);
      setInputVal('');
      setErrorMsg(null);
      onConfirmExit();
    } else {
      setErrorMsg('Quick check did not match — try again.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Parent confirmation to exit Kid Mode"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-sanctuary-border shadow-2xl p-5 sm:p-6 space-y-4 text-sanctuary-deep">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-2xl bg-sanctuary-tint text-sanctuary-pine flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-sanctuary-deep leading-tight">
                Parent Check
              </h3>
              <p className="text-xs text-sanctuary-muted mt-0.5">
                {childName
                  ? `Leaving ${childName}’s Kid Mode`
                  : 'Leaving Kid Mode'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cancel"
            className="min-h-[40px] min-w-[40px] rounded-xl text-sanctuary-muted hover:text-sanctuary-deep hover:bg-sanctuary-paper flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 1 && !usePin ? (
          <div className="space-y-4">
            <p className="text-sm text-sanctuary-muted leading-relaxed">
              Exit Kid Mode and return Anbu to your regular adult companion experience?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] rounded-2xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep px-4 py-2 text-xs font-semibold transition cursor-pointer"
              >
                Stay in Kid Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep(2);
                  setErrorMsg(null);
                  setInputVal('');
                }}
                className="min-h-[44px] rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-semibold transition cursor-pointer"
              >
                I’m a Parent · Continue
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleVerifySubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="parent-exit-gate-input"
                className="block text-xs font-semibold text-sanctuary-deep"
              >
                {usePin
                  ? 'Enter your 4-digit Parent PIN'
                  : `Quick parent check: What is ${challenge.a} + ${challenge.b}?`}
              </label>
              <input
                id="parent-exit-gate-input"
                type={usePin ? 'password' : 'text'}
                inputMode="numeric"
                autoFocus
                maxLength={4}
                value={inputVal}
                onChange={(e) => {
                  setInputVal(e.target.value.replace(/[^0-9]/g, ''));
                  setErrorMsg(null);
                }}
                placeholder={usePin ? '••••' : 'Type answer'}
                className="w-full min-h-[44px] rounded-2xl border border-sanctuary-mist bg-sanctuary-paper px-3.5 py-2.5 text-sm font-semibold text-sanctuary-deep tracking-widest focus:outline-none focus:border-sanctuary-deep"
              />
              {errorMsg && (
                <p className="text-xs font-medium text-rose-600">{errorMsg}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] rounded-2xl border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint text-sanctuary-deep px-4 py-2 text-xs font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl bg-sanctuary-deep hover:bg-sanctuary-deep-hover text-sanctuary-light px-4 py-2 text-xs font-semibold transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Exit Kid Mode</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
