'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, MailWarning } from 'lucide-react';
import { toast } from 'sonner';
import { resendVerification, verifyEmail } from '@/api/authService';
import { Input } from '@/components/ui/input';
import { LoadingState } from '@/components/ui/loading-state';
import { Spinner } from '@/components/ui/spinner';
import { getLocaleTexts } from '@/i18n';

const locale = getLocaleTexts();
const t = locale.pages.verifyEmail;
const notice = locale.pages.verifyNotice;

type Status = 'verifying' | 'success' | 'error';

// El token llega en el fragmento (#token=...) para que no viaje al servidor ni quede en logs.
function readTokenFromHash(): string | null {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return params.get('token');
}

export default function VerifyEmailPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('verifying');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'failed'>('idle');
  // React Strict Mode ejecuta el efecto dos veces en desarrollo; el token solo sirve una vez.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const token = readTokenFromHash();
    // Quita el token de la barra de direcciones y del historial.
    window.history.replaceState(null, '', window.location.pathname);

    if (!token) {
      setMessage(t.missingToken);
      setStatus('error');
      return;
    }
    verifyEmail(token)
      .then(() => setStatus('success'))
      .catch((err: unknown) => {
        setMessage(err instanceof Error ? err.message : t.missingToken);
        setStatus('error');
      });
  }, []);

  async function handleResend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim() || resendState === 'sending') return;
    setResendState('sending');
    try {
      await resendVerification(email.trim());
      setResendState('idle');
      toast.success(notice.resent);
    } catch {
      setResendState('failed');
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#071528] p-4">
      <div className="glass-card w-full max-w-md text-center">
        {status === 'verifying' && (
          <LoadingState label={t.verifying} className="justify-center text-white/70" />
        )}

        {status === 'success' && (
          <div className="flex flex-col items-center gap-4" role="status">
            <CheckCircle2 className="text-[var(--databi-primary)] size-12" aria-hidden="true" />
            <h1 className="text-white text-xl font-semibold">{t.successTitle}</h1>
            <p className="text-white text-sm">{t.successDescription}</p>
            <button type="button" className="btn-primary w-full" onClick={() => router.replace('/login')}>
              {t.goToLogin}
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center gap-4">
            <MailWarning className="text-amber-400 size-12" aria-hidden="true" />
            <h1 className="text-white text-xl font-semibold">{t.errorTitle}</h1>
            <p className="text-white text-sm" role="alert">
              {message}
            </p>

            <form onSubmit={handleResend} className="flex flex-col gap-3 w-full" noValidate>
              <p className="text-white/70 text-xs">{t.requestNew}</p>
              <Input
                name="email"
                type="email"
                autoComplete="email"
                placeholder={t.emailPlaceholder}
                className="auth-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button
                type="submit"
                className="btn-primary w-full"
                disabled={!email.trim() || resendState === 'sending'}
              >
                {resendState === 'sending' ? <Spinner aria-hidden="true" /> : null}
                {resendState === 'sending' ? notice.resending : notice.resend}
              </button>
              {resendState === 'failed' && (
                <p className="auth-hint-error-text text-sm" role="alert">
                  {notice.resendFailed}
                </p>
              )}
            </form>

            <button type="button" className="auth-link text-sm" onClick={() => router.replace('/login')}>
              {t.goToLogin}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
