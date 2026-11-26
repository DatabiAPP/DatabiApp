'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Eye, EyeOff, MailWarning } from 'lucide-react';
import { checkPassword, passwordStrength } from '@ikxvxn/databi-sharedtypes';
import { resetPassword } from '@/api/authService';
import { ApiError } from '@/api/apiClient';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import PasswordStrengthMeter from '@/components/login/PasswordStrengthMeter';
import { validatePasswordMatch } from '@/app/validators/fieldValidation';
import { getLocaleTexts } from '@/i18n';

const t = getLocaleTexts().pages.resetPassword;

type Status = 'form' | 'success' | 'invalid';

// El token llega en el fragmento (#token=...) para que no viaje al servidor ni quede en logs.
function readTokenFromHash(): string | null {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return params.get('token');
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const tokenRef = useRef<string | null>(null);
  const [status, setStatus] = useState<Status>('form');
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (tokenRef.current !== null) return;
    const token = readTokenFromHash();
    tokenRef.current = token ?? '';
    // Quita el token de la barra de direcciones y del historial.
    window.history.replaceState(null, '', window.location.pathname);
    if (!token) {
      setMessage(t.missingToken);
      setStatus('invalid');
    }
  }, []);

  // El Server además rechaza contraseñas que contengan el correo o el nombre del negocio.
  const check = useMemo(() => checkPassword(password), [password]);
  const strength = useMemo(() => passwordStrength(password), [password]);
  const mismatch = validatePasswordMatch(password, confirm);
  const canSubmit = !submitting && check.ok && confirm.length > 0 && !mismatch;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit || !tokenRef.current) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await resetPassword(tokenRef.current, password);
      setPassword('');
      setConfirm('');
      setStatus('success');
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : t.errorTitle;
      if (err instanceof ApiError && err.code === 'AUTH_RESET_TOKEN_INVALID') {
        setMessage(text);
        setStatus('invalid');
      } else {
        // Contraseña rechazada por el Server: el enlace sigue vivo, se puede corregir.
        setFormError(text);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#071528] p-4">
      <div className="glass-card w-full max-w-md">
        {status === 'form' && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <h1 className="text-white text-xl font-semibold">{t.title}</h1>
            <div className="relative">
              <Input
                name="password"
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder={t.password}
                className="auth-input pr-10"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onMouseDown={() => setShow(true)}
                onMouseUp={() => setShow(false)}
                onMouseLeave={() => setShow(false)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                tabIndex={-1}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <PasswordStrengthMeter password={password} check={check} strength={strength} />
            <Input
              name="confirmPassword"
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={t.confirmPassword}
              className="auth-input"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            {(mismatch || formError) && (
              <p className="auth-hint-error-text text-sm" role="alert">
                {mismatch ?? formError}
              </p>
            )}
            <button
              type="submit"
              className="btn-primary w-full"
              disabled={!canSubmit}
              aria-busy={submitting}
            >
              {submitting ? <Spinner aria-hidden="true" /> : null}
              {submitting ? t.submitting : t.submit}
            </button>
          </form>
        )}

        {status === 'success' && (
          <div className="flex flex-col items-center gap-4 text-center" role="status">
            <CheckCircle2 className="text-[var(--databi-primary)] size-12" aria-hidden="true" />
            <h1 className="text-white text-xl font-semibold">{t.successTitle}</h1>
            <p className="text-white text-sm">{t.successDescription}</p>
            <button type="button" className="btn-primary w-full" onClick={() => router.replace('/login')}>
              {t.goToLogin}
            </button>
          </div>
        )}

        {status === 'invalid' && (
          <div className="flex flex-col items-center gap-4 text-center">
            <MailWarning className="text-amber-400 size-12" aria-hidden="true" />
            <h1 className="text-white text-xl font-semibold">{t.errorTitle}</h1>
            <p className="text-white text-sm" role="alert">
              {message}
            </p>
            <button type="button" className="btn-primary w-full" onClick={() => router.replace('/login?recover=1')}>
              {t.requestNew}
            </button>
            <button type="button" className="auth-link text-sm" onClick={() => router.replace('/login')}>
              {t.goToLogin}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
