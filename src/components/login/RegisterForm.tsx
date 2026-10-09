'use client';

import { useState, useCallback, useMemo } from 'react';
import { useAppSelector } from '@/hooks/useStore';
import { useFieldBlur } from '@/hooks/useFieldBlur';
import { Input } from '@/components/ui/input';
import { Eye, EyeOff } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { checkPassword, passwordStrength } from '@/lib/passwordPolicy';
import PasswordStrengthMeter from '@/components/login/PasswordStrengthMeter';
import { getLocaleTexts } from '@/i18n';
import Stepper from '@/components/databi/Stepper';
import { Textarea } from '@/components/ui/textarea';
import NumericInput from '@/components/login/NumericInput';
import type { RegisterStep2Values, RegisterStep3Values } from '@/app/validators/fieldValidation';
import {
  validateEmail,
  validatePasswordMatch,
  validateIDNumber,
} from '@/app/validators/fieldValidation';
import { useGeoData } from '@/hooks/useGeoData';
import { register as registerAccount } from '@/api/authService';
import type { CompanyType } from '@ikxvxn/databi-sharedtypes';
import VerifyEmailNotice from '@/components/login/VerifyEmailNotice';
import {
  selectProvincias,
  selectCantones,
  selectDistritos,
  selectGeoError,
  selectGeoErrorPointer,
} from '@/store/geoSlice';

const locale = getLocaleTexts();
const t = locale.pages.register;

type CompanyTypeSelection = CompanyType | null;

interface RegisterFormProps {
  onBack: () => void;
}

const INITIAL_STEP2: RegisterStep2Values = {
  name: '',
  phone: '',
  province: '',
  canton: '',
  district: '',
  idNumber: '',
  economicActivity: '',
};

const INITIAL_STEP3: RegisterStep3Values = {
  email: '',
  password: '',
  confirmPassword: '',
};

interface FormState {
  step2: RegisterStep2Values;
  step3: RegisterStep3Values;
}

export default function RegisterForm({ onBack }: RegisterFormProps) {
  const provincias = useAppSelector(selectProvincias);
  const cantones = useAppSelector(selectCantones);
  const distritos = useAppSelector(selectDistritos);
  const geoError = useAppSelector(selectGeoError);
  const errorPointer = useAppSelector(selectGeoErrorPointer);

  const [step, setStep] = useState(1);
  const [idType, setIdType] = useState<CompanyTypeSelection>(null);
  const [form, setForm] = useState<FormState>({
    step2: INITIAL_STEP2,
    step3: INITIAL_STEP3,
  });
  const [error, setError] = useState<string | null>(null);
  const [errorFields, setErrorFields] = useState<Set<string>>(new Set());
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Tras registrarse no hay sesión: la cuenta espera a que se confirme el correo.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  // Hook que maneja la carga en cascada de datos geográficos
  const { loadingCantones, loadingDistritos } = useGeoData({
    province: form.step2.province,
    canton: form.step2.canton,
  });

  const setField = useCallback(
    <K extends keyof RegisterStep2Values>(name: K, value: RegisterStep2Values[K]) => {
      setForm((prev) => {
        const next = { ...prev, step2: { ...prev.step2, [name]: value } };
        if (name === 'province') {
          next.step2.canton = '';
          next.step2.district = '';
        }
        if (name === 'canton') next.step2.district = '';
        return next;
      });
    },
    []
  );

  const setFieldStep3 = useCallback(
    <K extends keyof RegisterStep3Values>(name: K, value: RegisterStep3Values[K]) => {
      setForm((prev) => ({
        ...prev,
        step3: { ...prev.step3, [name]: value },
      }));
    },
    []
  );

  const { onBlur: handleEmailBlur, onDebouncedChange: onEmailChange } = useFieldBlur(
    'email',
    form.step3.email,
    validateEmail,
    setError,
    setErrorFields
  );
  // La política se evalúa en vivo (no al perder el foco): depende también del correo y del nombre del negocio.
  const passwordContext = useMemo(
    () => ({ email: form.step3.email, names: [form.step2.name] }),
    [form.step3.email, form.step2.name]
  );
  const passwordCheck = useMemo(
    () => checkPassword(form.step3.password, passwordContext),
    [form.step3.password, passwordContext]
  );
  const strength = useMemo(
    () => passwordStrength(form.step3.password, passwordContext),
    [form.step3.password, passwordContext]
  );
  const { onBlur: handleConfirmPasswordBlur, onDebouncedChange: onConfirmPasswordChange } =
    useFieldBlur(
      'confirmPassword',
      form.step3.confirmPassword,
      (v) => validatePasswordMatch(form.step3.password, v),
      setError,
      setErrorFields
    );
  const { onBlur: handlePhoneBlur, onDebouncedChange: onPhoneChange } = useFieldBlur(
    'phone',
    form.step2.phone,
    validateIDNumber,
    setError,
    setErrorFields
  );

  const handleNext = useCallback(() => {
    if (step === 1 && idType) {
      setStep(2);
    } else if (step === 2) {
      const isStep2Valid = Object.values(form.step2).every((v) => v.trim() !== '');
      if (isStep2Valid) {
        setStep(3);
      }
    }
  }, [step, idType, form.step2]);

  const handleBack = useCallback(() => {
    if (step > 1) {
      if (errorFields.size > 0) {
        if (step === 2) {
          const fieldsToDelete = Array.from(errorFields).filter(
            (f) => f === 'phone' || f === 'idNumber'
          );
          if (fieldsToDelete.length > 0) {
            setForm((prev) => {
              const newStep2 = { ...prev.step2 };
              fieldsToDelete.forEach((f) => {
                (newStep2 as Record<string, string>)[f] = '';
              });
              return { ...prev, step2: newStep2 };
            });
          }
        } else if (step === 3) {
          const fieldsToDelete = Array.from(errorFields).filter((f) => f === 'email');
          setForm((prev) => {
            const newStep3 = { ...prev.step3 };
            fieldsToDelete.forEach((f) => {
              (newStep3 as Record<string, string>)[f] = '';
            });
            return { ...prev, step3: newStep3 };
          });
        }
      }
      // Siempre borrar passwords al volver del paso 3
      if (step === 3) {
        setForm((prev) => ({
          ...prev,
          step3: { ...prev.step3, password: '', confirmPassword: '' },
        }));
        setShowPassword(false);
        setShowConfirmPassword(false);
      }
      setStep(step - 1);
      setError(null);
      setErrorFields(new Set());
    } else {
      onBack();
    }
  }, [step, onBack, errorFields]);

  const handleFinish = useCallback(async () => {
    if (!idType) return;
    setError(null);
    setSubmitting(true);
    try {
      const { email } = await registerAccount({
        businessName: form.step2.name,
        companyType: idType,
        phone: form.step2.phone,
        idNumber: form.step2.idNumber,
        economicActivity: form.step2.economicActivity,
        provinceId: Number(form.step2.province),
        cantonId: Number(form.step2.canton),
        districtId: Number(form.step2.district),
        email: form.step3.email,
        password: form.step3.password,
      });
      setPendingEmail(email);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : locale.common.errors.unknown;
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }, [form, idType]);

  const isStep2Complete =
    Object.values(form.step2).every((v) => v.trim() !== '') &&
    errorFields.size === 0 &&
    !error &&
    !geoError;
  const isStep3Complete =
    form.step3.email &&
    form.step3.password &&
    passwordCheck.ok &&
    form.step3.confirmPassword &&
    form.step3.password === form.step3.confirmPassword &&
    !error &&
    errorFields.size === 0;

  if (pendingEmail) {
    return (
      <div className="flex flex-1 flex-col justify-center m-4">
        <div className="w-full max-w-lg mx-auto">
          <VerifyEmailNotice email={pendingEmail} onBackToLogin={onBack} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col justify-center m-4">
      <div className="w-full max-w-lg mx-auto min-h-[530px] flex flex-col">
        <div className="mb-6">
          <h1 className="text-white text-3xl font-semibold">{t.title}</h1>
          <p className="text-white text-sm mt-3 leading-relaxed min-h-[3rem]">
            {step === 3 ? t.step3?.subtitle || t.subtitle : t.subtitle}
          </p>
        </div>

        <Stepper steps={3} currentStep={step} className="mb-8" />

        {/* Contenido del paso — flex-1 empuja footer hacia abajo */}
        <div className="flex-1">
          {/* Paso 1 */}
          {step === 1 && (
            <div className="flex flex-col gap-3">
              <p className="text-white text-2xl font-semibold mb-2">{t.step1.question}</p>
              {(
                [
                  { value: 'juridica' as CompanyType, label: t.step1.juridica },
                  { value: 'fisica' as CompanyType, label: t.step1.fisica },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={cn('option-card', idType === opt.value && 'option-card-active')}
                  onClick={() => setIdType(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Paso 2 */}
          {step === 2 && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <Input
                    name="name"
                    placeholder={t.step2.name}
                    className="auth-input"
                    value={form.step2.name}
                    onChange={(e) => setField('name', e.target.value)}
                  />
                </div>
                <div>
                  <NumericInput
                    name="phone"
                    placeholder={t.step2.phone}
                    className="auth-input"
                    value={form.step2.phone}
                    onValueChange={(_, v) => {
                      setField('phone', v);
                      onPhoneChange(v);
                    }}
                    onBlur={handlePhoneBlur}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Select
                    value={form.step2.province}
                    onValueChange={(v) => setField('province', v)}
                    disabled={errorPointer === 1}
                  >
                    <SelectTrigger className="auth-select w-full">
                      <SelectValue placeholder={t.step2.province} />
                    </SelectTrigger>
                    <SelectContent className="auth-select-content">
                      {provincias.map((p) => (
                        <SelectItem
                          key={p.idProvincia}
                          value={String(p.idProvincia)}
                          className="auth-select-item"
                        >
                          {p.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Select
                    value={form.step2.canton}
                    onValueChange={(v) => setField('canton', v)}
                    disabled={!form.step2.province || loadingCantones || errorPointer === 1}
                  >
                    <SelectTrigger className="auth-select w-full">
                      {loadingCantones && form.step2.province ? (
                        <div className="flex items-center gap-2">
                          <Spinner className="size-3" />
                          <span className="text-sm text-muted-foreground">{t.step2.canton}</span>
                        </div>
                      ) : (
                        <SelectValue placeholder={t.step2.canton} />
                      )}
                    </SelectTrigger>
                    <SelectContent className="auth-select-content">
                      {cantones.map((c) => (
                        <SelectItem
                          key={c.idCanton}
                          value={String(c.idCanton)}
                          className="auth-select-item"
                        >
                          {c.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Select
                    value={form.step2.district}
                    onValueChange={(v) => setField('district', v)}
                    disabled={!form.step2.canton || loadingDistritos || errorPointer !== null}
                  >
                    <SelectTrigger className="auth-select w-full">
                      {loadingDistritos && form.step2.canton ? (
                        <div className="flex items-center gap-2">
                          <Spinner className="size-3" />
                          <span className="text-sm text-muted-foreground">{t.step2.district}</span>
                        </div>
                      ) : (
                        <SelectValue placeholder={t.step2.district} />
                      )}
                    </SelectTrigger>
                    <SelectContent className="auth-select-content">
                      {distritos.map((d) => (
                        <SelectItem
                          key={d.idDistrito}
                          value={String(d.idDistrito)}
                          className="auth-select-item"
                        >
                          {d.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <NumericInput
                  name="idNumber"
                  placeholder={t.step2.idNumber}
                  className="auth-input"
                  value={form.step2.idNumber}
                  onValueChange={(_, v) => setField('idNumber', v)}
                />
              </div>

              <div>
                <Textarea
                  name="economicActivity"
                  placeholder={t.step2.economicActivity}
                  className="auth-textarea min-h-[4.5rem]"
                  value={form.step2.economicActivity}
                  onChange={(e) => setField('economicActivity', e.target.value)}
                />
              </div>
            </div>
          )}

          {/* Paso 3 */}
          {step === 3 && (
            <div className="flex flex-col gap-3">
              <div>
                <Input
                  name="email"
                  type="email"
                  placeholder={t.step3.email}
                  className="auth-input"
                  value={form.step3.email}
                  onChange={(e) => {
                    setFieldStep3('email', e.target.value);
                    onEmailChange(e.target.value);
                  }}
                  onBlur={handleEmailBlur}
                />
              </div>
              <div className="relative">
                <Input
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={t.step3.password}
                  className="auth-input pr-10"
                  value={form.step3.password}
                  autoComplete="new-password"
                  onChange={(e) => setFieldStep3('password', e.target.value)}
                />
                <button
                  type="button"
                  onMouseDown={() => setShowPassword(true)}
                  onMouseUp={() => setShowPassword(false)}
                  onMouseLeave={() => setShowPassword(false)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <PasswordStrengthMeter
                password={form.step3.password}
                check={passwordCheck}
                strength={strength}
              />
              <div className="relative">
                <Input
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder={t.step3.confirmPassword}
                  className="auth-input pr-10"
                  value={form.step3.confirmPassword}
                  autoComplete="new-password"
                  onChange={(e) => {
                    setFieldStep3('confirmPassword', e.target.value);
                    onConfirmPasswordChange(e.target.value);
                  }}
                  onBlur={handleConfirmPasswordBlur}
                />
                <button
                  type="button"
                  onMouseDown={() => setShowConfirmPassword(true)}
                  onMouseUp={() => setShowConfirmPassword(false)}
                  onMouseLeave={() => setShowConfirmPassword(false)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                  tabIndex={-1}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}
        </div>

        <div>
          {(error || geoError) && (
            <p className="auth-hint-error-text text-xs font-medium" role="alert">
              {error ?? geoError}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-between mt-4">
          <button type="button" className="btn-secondary px-8" onClick={handleBack}>
            {t.back}
          </button>
          <button
            type="button"
            className="btn-primary px-8"
            onClick={step === 3 ? handleFinish : handleNext}
            disabled={
              step === 1 ? !idType : step === 2 ? !isStep2Complete : !isStep3Complete || submitting
            }
          >
            {step === 3 && submitting ? (
              <Spinner className="size-4" />
            ) : step === 3 ? (
              t.finish
            ) : (
              t.next
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
