'use client';

import { useEffect, useState } from 'react';
import { MailCheck } from 'lucide-react';
import { resendVerification } from '@/api/authService';
import { getLocaleTexts } from '@/i18n';

const t = getLocaleTexts().pages.verifyNotice;

// Igual que el cooldown del Server: pedir antes solo recibiría la misma respuesta sin enviar nada.
const RESEND_COOLDOWN_SECONDS = 60;

interface VerifyEmailNoticeProps {
  email: string;
  onBackToLogin: () => void;
}

export default function VerifyEmailNotice({ email, onBackToLogin }: VerifyEmailNoticeProps) {
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  async function handleResend() {
    setSending(true);
    setFeedback(null);
    try {
      await resendVerification(email);
      setFeedback({ ok: true, text: t.resent });
    } catch {
      setFeedback({ ok: false, text: t.resendFailed });
    } finally {
      setSending(false);
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
    }
  }

  const resendDisabled = sending || secondsLeft > 0;

  return (
    <div className="flex flex-col items-center gap-4 text-center" role="status">
      <MailCheck className="text-[var(--databi-primary)] size-12" aria-hidden="true" />
      <h2 className="text-white text-2xl font-semibold">{t.title}</h2>
      <p className="text-white text-sm leading-relaxed">{t.description(email)}</p>
      <p className="text-white/60 text-xs">{t.spamHint}</p>

      {feedback && (
        <p
          className={feedback.ok ? 'text-white/80 text-sm' : 'auth-hint-error-text text-sm'}
          role={feedback.ok ? 'status' : 'alert'}
        >
          {feedback.text}
        </p>
      )}

      <div className="flex flex-col gap-2 w-full max-w-xs mt-2">
        <button type="button" className="btn-primary w-full" onClick={onBackToLogin}>
          {t.backToLogin}
        </button>
        <button
          type="button"
          className="btn-secondary w-full"
          onClick={handleResend}
          disabled={resendDisabled}
        >
          {sending ? t.resending : secondsLeft > 0 ? t.resendIn(secondsLeft) : t.resend}
        </button>
      </div>
    </div>
  );
}