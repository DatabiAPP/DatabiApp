'use client';

import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { forgotPassword } from '@/api/authService';
import { validateEmail } from '@/app/validators/fieldValidation';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getLocaleTexts } from '@/i18n';

const locale = getLocaleTexts();
const t = locale.pages.forgotPassword;

interface ForgotPasswordFormProps {
  initialEmail?: string;
  onBack: () => void;
}

export default function ForgotPasswordForm({ initialEmail = '', onBack }: ForgotPasswordFormProps) {
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const formatError = !email.trim() ? locale.pages.login.errors.emailInvalid : validateEmail(email.trim());
    if (formatError) {
      setError(locale.pages.login.errors.emailInvalid);
      return;
    }
    setError(null);
    setSending(true);
    try {
      await forgotPassword(email.trim());
      // Mismo mensaje exista o no la cuenta: el Server responde igual y aquí tampoco se distingue.
      setSent(true);
    } catch {
      setError(t.failed);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="glass-card m-4">
      {sent ? (
        <div className="flex flex-col items-center gap-4 text-center" role="status">
          <MailCheck className="text-[var(--databi-primary)] size-12" aria-hidden="true" />
          <h1 className="text-white text-lg font-semibold">{t.sentTitle}</h1>
          <p className="text-white text-sm leading-relaxed">{t.sentDescription}</p>
          <p className="text-white/60 text-xs">{t.spamHint}</p>
          <button type="button" className="btn-primary w-full" onClick={onBack}>
            {t.back}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-7">
            <h1 className="text-white text-lg font-semibold">{t.title}</h1>
            <p className="text-white text-sm mt-1">{t.subtitle}</p>
          </div>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="forgot-email" className="text-white text-sm">
                {t.emailLabel}
              </Label>
              <Input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
                className="auth-input"
                disabled={sending}
              />
            </div>
            <div className="min-h-6">
              {error && (
                <p className="hint-error-text text-sm font-semibold" role="alert">
                  {error}
                </p>
              )}
            </div>
            <button type="submit" className="btn-primary w-full h-10" disabled={sending}>
              {sending ? t.submitting : t.submit}
            </button>
            <button type="button" className="auth-link text-sm" onClick={onBack} disabled={sending}>
              {t.back}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
