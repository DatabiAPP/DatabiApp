'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SiGoogle } from 'react-icons/si';
import { loginLocal, startGoogleLogin } from '@/api/authService';
import { getLocaleTexts } from '@/i18n';
import Image from 'next/image';

const locale = getLocaleTexts();
const t = locale.pages.login;

interface LoginFormState {
  email: string;
  password: string;
}

const INITIAL_STATE: LoginFormState = { email: '', password: '' };

interface LoginFormProps {
  onCreateAccount: () => void;
}

export default function LoginForm({ onCreateAccount }: LoginFormProps) {
  const router = useRouter();
  const [form, setForm] = useState<LoginFormState>(INITIAL_STATE);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await loginLocal({ email: form.email, password: form.password });
      router.push('/inicio');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setIsGoogleLoading(true);
    try {
      await startGoogleLogin();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.google);
      setIsGoogleLoading(false);
    }
  }

  const isDisabled = isLoading || isGoogleLoading;

  return (
    <div className="glass-card m-4">
      <Image
        src="/databilogo.svg"
        alt="Databi logo"
        width={90}
        height={70}
        priority
        className=" md:hidden mx-auto m-5 select-none"
      />
      <div className="mb-7">
        <h1 className="text-white text-lg font-semibold">{t.title}</h1>
        <p className="text-white text-sm mt-1">{t.subtitle}</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        {/* Email */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email" className="text-white text-sm">
            {t.emailLabel}
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
            className="auth-input"
            disabled={isDisabled}
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-white/80 text-sm">
              {t.passwordLabel}
            </Label>
            <button
              type="button"
              className="auth-link"
              tabIndex={0}
              onClick={() => {
                // TODO: navegación a recuperar contraseña
              }}
            >
              {t.forgotPassword}
            </button>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={handleChange}
            className="auth-input"
            disabled={isDisabled}
            required
          />
        </div>

        {error && (
          <p className="hint-error-text mb-4 text-sm" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" className="btn-primary w-full mt-1 h-10" disabled={isDisabled}>
          {isLoading ? t.submittingButton : t.submitButton}
        </Button>
      </form>

      <button
        type="button"
        className="btn-secondary w-full mt-3"
        onClick={handleGoogleLogin}
        disabled={isDisabled}
      >
        <SiGoogle className="h-4 w-4 shrink-0" aria-hidden="true" />
        {isGoogleLoading ? t.googleConnecting : t.googleButton}
      </button>

      <p className="text-center text-white/40 text-xs mt-6">
        {t.noAccount}{' '}
        <button type="button" className="auth-link" onClick={onCreateAccount}>
          {t.createAccount}
        </button>
      </p>
    </div>
  );
}
