'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Image from 'next/image';
import { SiGoogle } from 'react-icons/si';
import { loginLocal, startGoogleLogin } from '@/api/authService';
import { getLocaleTexts } from '@/i18n';
import { validateEmail } from '@/app/validators/fieldValidation';
import { useFieldBlur } from '@/hooks/useFieldBlur';
import { useAppDispatch } from '@/hooks/useStore';
import { setSession, setSelectedCompany } from '@/store/authSlice';
import { getCompanies } from '@/api/companyService';
import { normalizeError } from '@/utils/errorNormalizer';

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

const validatePasswordLogin = (v: string): string | null => {
  if (!v) return t.errors.passwordRequired;
  return null;
};

// Helper to validate email format only (for general error area)
const validateEmailFormat = (v: string): string | null => {
  if (!v) return null;
  const err = validateEmail(v);
  return err ? t.errors.emailInvalid : null;
};

export default function LoginForm({ onCreateAccount }: LoginFormProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [form, setForm] = useState<LoginFormState>(INITIAL_STATE);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Set<string>>(new Set());
  const [fieldErrorMessages, setFieldErrorMessages] = useState<Record<string, string>>({});

  const setFieldError = (field: string, message: string | null) => {
    if (message) {
      setError(message);
    }
  };

  const {
    onBlur: emailBlur,
    onDebouncedChange: onEmailChange,
    validate: validateEmail_,
  } = useFieldBlur(
    'email',
    form.email,
    validateEmail,
    (msg) => setFieldError('email', msg),
    setFieldErrors
  );

  const {
    onBlur: passwordBlur,
    onDebouncedChange: onPasswordChange,
    validate: validatePassword_,
  } = useFieldBlur(
    'password',
    form.password,
    validatePasswordLogin,
    (msg) => setFieldError('password', msg),
    setFieldErrors
  );

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isLoading || isGoogleLoading) return;

    // Validate email format and show in general error area if invalid
    const emailFormatError = validateEmailFormat(form.email);
    if (emailFormatError) {
      setError(emailFormatError);
      return;
    }

    // Validate required fields (errors shown below inputs via hook)
    validateEmail_(form.email);
    validatePassword_(form.password);

    // Check if there are field-level errors
    if (fieldErrors.size > 0) return;

    setError(null);
    setIsLoading(true);
    try {
      // 1. Login y obtener sesión del servidor
      const { session } = await loginLocal({ email: form.email, password: form.password });

      // 2. Sincronizar sesión en Redux (PRIMERO, sin esperar getCompanies)
      dispatch(setSession(session));

      // 3. Obtener empresas del usuario
      const companyIds = session.user.companyIds ?? [];
      const companies = companyIds.length > 0 ? await getCompanies(companyIds) : [];

      // 4. Si hay 1 empresa, seleccionarla y redirigir. Si hay múltiples, elegir.
      if (companies.length === 1) {
        dispatch(setSelectedCompany(String(companies[0]._id)));
        router.push('/inicio');
      } else {
        router.push('/login/select-business');
      }
    } catch (err: unknown) {
      const { type, message } = normalizeError(err);

      // Mostrar mensaje amigable según el tipo de error
      if (type === 'server_unavailable') {
        setError(t.errors.serverUnavailable);
      } else if (type === 'auth') {
        setError(t.errors.invalidCredentials ?? message);
      } else if (type === 'validation') {
        setError(t.errors.validationError ?? message);
      } else {
        setError(message || t.errors.generic);
      }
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
      const { message, type } = normalizeError(err);

      if (type === 'server_unavailable') {
        setError(t.errors.serverUnavailable);
      } else {
        setError(message || t.errors.google);
      }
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
            onBlur={emailBlur}
            className="auth-input"
            disabled={isDisabled}
            required
            aria-invalid={fieldErrors.has('email')}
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
            onBlur={passwordBlur}
            className="auth-input"
            disabled={isDisabled}
            required
            aria-invalid={fieldErrors.has('password')}
          />
        </div>

        <div className="h-6">
          {error && (
            <p className="hint-error-text text-sm font-semibold line-clamp-1" role="alert">
              {error}
            </p>
          )}
        </div>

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
