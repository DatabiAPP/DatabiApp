'use client';

import { useMemo, useState } from 'react';
import { checkPassword, passwordStrength } from '@ikxvxn/databi-sharedtypes';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import PasswordStrengthMeter from '@/components/login/PasswordStrengthMeter';
import VerifyEmailNotice from '@/components/login/VerifyEmailNotice';
import { register as registerAccount } from '@/api/authService';
import { getLocaleTexts } from '@/i18n';

interface RegisterFormProps {
  onBack: () => void;
}

export default function RegisterForm({ onBack }: RegisterFormProps) {
  const text = getLocaleTexts().pages.publicRegister;
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const passwordContext = useMemo(
    () => ({ email: form.email, names: [form.name] }),
    [form.email, form.name]
  );
  const passwordCheck = useMemo(
    () => checkPassword(form.password, passwordContext),
    [form.password, passwordContext]
  );
  const strength = useMemo(
    () => passwordStrength(form.password, passwordContext),
    [form.password, passwordContext]
  );

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!passwordCheck.ok || form.password !== form.confirmPassword) {
      setError(text.passwordInvalid);
      return;
    }
    setSubmitting(true);
    try {
      const result = await registerAccount({
        name: form.name,
        email: form.email,
        password: form.password,
      });
      setPendingEmail(result.email);
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : text.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  if (pendingEmail) {
    return (
      <div className="m-4 flex flex-1 flex-col justify-center">
        <div className="mx-auto w-full max-w-lg">
          <VerifyEmailNotice email={pendingEmail} onBackToLogin={onBack} />
        </div>
      </div>
    );
  }

  return (
    <div className="m-4 flex flex-1 flex-col justify-center">
      <form onSubmit={submit} className="mx-auto flex w-full max-w-lg flex-col gap-4">
        <div className="mb-2">
          <h1 className="text-3xl font-semibold text-white">{text.title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-white">{text.description}</p>
        </div>
        <Input
          required
          name="name"
          autoComplete="name"
          maxLength={200}
          placeholder={text.name}
          className="auth-input"
          value={form.name}
          onChange={event => setForm(current => ({ ...current, name: event.target.value }))}
        />
        <Input
          required
          name="email"
          type="email"
          autoComplete="email"
          placeholder={text.email}
          className="auth-input"
          value={form.email}
          onChange={event => setForm(current => ({ ...current, email: event.target.value }))}
        />
        <div className="relative">
          <Input
            required
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder={text.password}
            className="auth-input pr-10"
            value={form.password}
            onChange={event => setForm(current => ({ ...current, password: event.target.value }))}
          />
          <button
            type="button"
            aria-label={showPassword ? text.hidePassword : text.showPassword}
            onClick={() => setShowPassword(current => !current)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
          >
            {showPassword ? text.hidePassword : text.showPassword}
          </button>
        </div>
        <PasswordStrengthMeter
          password={form.password}
          check={passwordCheck}
          strength={strength}
        />
        <Input
          required
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          placeholder={text.confirmPassword}
          className="auth-input"
          value={form.confirmPassword}
          onChange={event =>
            setForm(current => ({ ...current, confirmPassword: event.target.value }))
          }
        />
        {error ? <p role="alert" className="auth-hint-error-text text-xs font-medium">{error}</p> : null}
        <div className="mt-2 flex justify-between">
          <button type="button" className="btn-secondary px-8" onClick={onBack}>
            {text.back}
          </button>
          <button
            type="submit"
            className="btn-primary px-8"
            disabled={submitting || !form.name || !form.email || !passwordCheck.ok || form.password !== form.confirmPassword}
          >
            {submitting ? <Spinner className="size-4" /> : text.createAccount}
          </button>
        </div>
      </form>
    </div>
  );
}
