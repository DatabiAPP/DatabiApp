'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Eye, EyeOff, MailWarning } from 'lucide-react';
import { checkPassword, passwordStrength } from '@ikxvxn/databi-sharedtypes';
import { acceptInvitation } from '@/api/authService';
import { ApiError } from '@/api/apiClient';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import PasswordStrengthMeter from '@/components/login/PasswordStrengthMeter';
import { validatePasswordMatch } from '@/app/validators/fieldValidation';
import { getLocaleTexts } from '@/i18n';

const text = getLocaleTexts().pages.acceptInvitation;

type Status = 'form' | 'success' | 'invalid';

function readTokenFromHash(): string | null {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return params.get('token');
}

export default function AcceptInvitationPage() {
  const router = useRouter();
  const tokenRef = useRef<string | null>(null);
  const [status, setStatus] = useState<Status>('form');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    if (tokenRef.current !== null) return;
    const token = readTokenFromHash();
    tokenRef.current = token ?? '';
    window.history.replaceState(null, '', window.location.pathname);
    if (!token) {
      setLinkError(text.missingToken);
      setStatus('invalid');
    }
  }, []);

  const check = useMemo(() => checkPassword(password), [password]);
  const strength = useMemo(() => passwordStrength(password), [password]);
  const mismatch = validatePasswordMatch(password, confirm);
  const canSubmit = !submitting && check.ok && confirm.length > 0 && !mismatch;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit || !tokenRef.current) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await acceptInvitation(tokenRef.current, password);
      setPassword('');
      setConfirm('');
      setStatus('success');
    } catch (requestError: unknown) {
      const message = requestError instanceof Error ? requestError.message : text.errorTitle;
      if (requestError instanceof ApiError && requestError.code === 'AUTH_INVITATION_TOKEN_INVALID') {
        setLinkError(message);
        setStatus('invalid');
      } else {
        setFormError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#071528] p-4">
      <div className="glass-card w-full max-w-md">
        {status === 'form' ? (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <h1 className="text-xl font-semibold text-white">{text.title}</h1>
            <p className="text-sm text-white/80">{text.description}</p>
            <div className="relative">
              <Input
                name="password"
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder={text.password}
                className="auth-input pr-10"
                value={password}
                onChange={event => setPassword(event.target.value)}
                disabled={submitting}
              />
              <button
                type="button"
                onMouseDown={() => setShow(true)}
                onMouseUp={() => setShow(false)}
                onMouseLeave={() => setShow(false)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 transition-colors hover:text-white"
                aria-label={show
                  ? getLocaleTexts().pages.publicRegister.hidePassword
                  : getLocaleTexts().pages.publicRegister.showPassword}
              >
                {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
            <PasswordStrengthMeter password={password} check={check} strength={strength} />
            <Input
              name="confirmPassword"
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={text.confirmPassword}
              className="auth-input"
              value={confirm}
              onChange={event => setConfirm(event.target.value)}
              disabled={submitting}
            />
            {(mismatch || formError) ? (
              <p className="auth-hint-error-text text-sm" role="alert">{mismatch ?? formError}</p>
            ) : null}
            <button
              type="submit"
              className="btn-primary w-full"
              disabled={!canSubmit}
              aria-busy={submitting}
            >
              {submitting ? <Spinner aria-hidden="true" /> : null}
              {submitting ? text.submitting : text.submit}
            </button>
          </form>
        ) : null}

        {status === 'success' ? (
          <div className="flex flex-col items-center gap-4 text-center" role="status">
            <CheckCircle2 className="size-12 text-[var(--databi-primary)]" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-white">{text.successTitle}</h1>
            <p className="text-sm text-white">{text.successDescription}</p>
            <button type="button" className="btn-primary w-full" onClick={() => router.replace('/login')}>
              {text.goToLogin}
            </button>
          </div>
        ) : null}

        {status === 'invalid' ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <MailWarning className="size-12 text-amber-400" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-white">{text.errorTitle}</h1>
            <p className="text-sm text-white" role="alert">{linkError ?? text.missingToken}</p>
            <button type="button" className="btn-primary w-full" onClick={() => router.replace('/auth/verify-email')}>
              {text.requestNew}
            </button>
            <button type="button" className="auth-link text-sm" onClick={() => router.replace('/login')}>
              {text.goToLogin}
            </button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
