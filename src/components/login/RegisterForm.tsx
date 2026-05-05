'use client';

import { useState, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { getLocaleTexts } from '@/i18n';
import Stepper from '@/components/databi/Stepper';
import { Textarea } from '@/components/ui/textarea';
import NumericInput from '@/components/login/NumericInput';
import type { RegisterStep2Values } from '@/app/validators/fieldValidation';
import { validateEmail } from '@/app/validators/fieldValidation';

const locale = getLocaleTexts();
const t = locale.pages.register;

// TODO: reemplazar con fetch a la API (mover a useLocations hook cuando esté disponible)
const MOCK_PROVINCES = [
  { value: 'sj', label: 'San José' },
  { value: 'al', label: 'Alajuela' },
  { value: 'ca', label: 'Cartago' },
  { value: 'he', label: 'Heredia' },
  { value: 'gu', label: 'Guanacaste' },
  { value: 'pu', label: 'Puntarenas' },
  { value: 'li', label: 'Limón' },
];

const MOCK_CANTONS: Record<string, { value: string; label: string }[]> = {
  sj: [
    { value: 'sj-sj', label: 'San José' },
    { value: 'sj-esc', label: 'Escazú' },
    { value: 'sj-dej', label: 'Desamparados' },
  ],
  al: [
    { value: 'al-al', label: 'Alajuela' },
    { value: 'al-sr', label: 'San Ramón' },
    { value: 'al-gr', label: 'Grecia' },
  ],
  ca: [
    { value: 'ca-ca', label: 'Cartago' },
    { value: 'ca-pb', label: 'Paraíso' },
    { value: 'ca-lu', label: 'La Unión' },
  ],
  he: [
    { value: 'he-he', label: 'Heredia' },
    { value: 'he-ba', label: 'Barva' },
    { value: 'he-sb', label: 'Santa Bárbara' },
  ],
  gu: [
    { value: 'gu-li', label: 'Liberia' },
    { value: 'gu-ni', label: 'Nicoya' },
  ],
  pu: [
    { value: 'pu-pu', label: 'Puntarenas' },
    { value: 'pu-es', label: 'Esparza' },
  ],
  li: [
    { value: 'li-li', label: 'Limón' },
    { value: 'li-po', label: 'Pococí' },
  ],
};

const MOCK_DISTRICTS: Record<string, { value: string; label: string }[]> = {
  'sj-sj': [
    { value: 'sj-sj-car', label: 'Carmen' },
    { value: 'sj-sj-mer', label: 'Merced' },
    { value: 'sj-sj-hos', label: 'Hospital' },
  ],
  'sj-esc': [
    { value: 'sj-esc-esc', label: 'Escazú' },
    { value: 'sj-esc-sra', label: 'San Rafael' },
  ],
  'al-al': [
    { value: 'al-al-al', label: 'Alajuela' },
    { value: 'al-al-sj', label: 'San José' },
  ],
  'ca-ca': [
    { value: 'ca-ca-ca', label: 'Oriental' },
    { value: 'ca-ca-occ', label: 'Occidental' },
  ],
};

type CompanyType = 'juridica' | 'fisica' | null;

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
  email: '',
  economicActivity: '',
};

export default function RegisterForm({ onBack }: RegisterFormProps) {
  const [step, setStep] = useState(1);
  const [idType, setIdType] = useState<CompanyType>(null);
  const [form, setForm] = useState<RegisterStep2Values>(INITIAL_STEP2);
  const [error, setError] = useState<string | null>(null);

  const setField = useCallback(
    <K extends keyof RegisterStep2Values>(name: K, value: RegisterStep2Values[K]) => {
      setForm((prev) => {
        const next = { ...prev, [name]: value };
        if (name === 'province') {
          next.canton = '';
          next.district = '';
        }
        if (name === 'canton') next.district = '';
        return next;
      });
      if (name === 'email') setError(null);
    },
    []
  );

  const handleEmailBlur = useCallback(() => {
    setError(validateEmail(form.email));
  }, [form.email]);

  const handleNext = useCallback(() => {
    if (idType) setStep(2);
  }, [idType]);

  const handleBack = useCallback(() => {
    if (step === 2) {
      setStep(1);
    } else {
      onBack();
    }
  }, [step, onBack]);

  const handleFinish = useCallback(() => {
    // TODO: submit
  }, []);

  const isStep2Complete = Object.values(form).every((v) => v.trim() !== '') && !error;

  const cantons = form.province ? (MOCK_CANTONS[form.province] ?? []) : [];
  const districts = form.canton ? (MOCK_DISTRICTS[form.canton] ?? []) : [];

  return (
    <div className="flex flex-1 flex-col justify-center m-4">
      <div className="w-full max-w-lg mx-auto">
        <div className="mb-6">
          <h1 className="text-white text-3xl font-semibold">{t.title}</h1>
          <p className="text-white text-sm mt-3 leading-relaxed">{t.subtitle}</p>
        </div>

        <Stepper steps={2} currentStep={step} className="mb-8" />

        {/* Paso 1 */}
        {step === 1 && (
          <div className="flex flex-col gap-3 min-h-[255px]">
            <p className="text-white text-2xl font-semibold mb-2">{t.step1.question}</p>
            {(
              [
                { value: 'juridica' as const, label: t.step1.juridica },
                { value: 'fisica' as const, label: t.step1.fisica },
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
          <div className="flex flex-col gap-3 min-h-[255px]">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Input
                  name="name"
                  placeholder={t.step2.name}
                  className="auth-input"
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value)}
                />
              </div>
              <div>
                <NumericInput
                  name="phone"
                  placeholder={t.step2.phone}
                  className="auth-input"
                  value={form.phone}
                  onValueChange={(_, v) => setField('phone', v)}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <Select value={form.province} onValueChange={(v) => setField('province', v)}>
                  <SelectTrigger className="auth-select w-full">
                    <SelectValue placeholder={t.step2.province} />
                  </SelectTrigger>
                  <SelectContent className="auth-select-content">
                    {MOCK_PROVINCES.map((p) => (
                      <SelectItem key={p.value} value={p.value} className="auth-select-item">
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Select
                  value={form.canton}
                  onValueChange={(v) => setField('canton', v)}
                  disabled={!form.province}
                >
                  <SelectTrigger className="auth-select w-full">
                    <SelectValue placeholder={t.step2.canton} />
                  </SelectTrigger>
                  <SelectContent className="auth-select-content">
                    {cantons.map((c) => (
                      <SelectItem key={c.value} value={c.value} className="auth-select-item">
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Select
                  value={form.district}
                  onValueChange={(v) => setField('district', v)}
                  disabled={!form.canton}
                >
                  <SelectTrigger className="auth-select w-full">
                    <SelectValue placeholder={t.step2.district} />
                  </SelectTrigger>
                  <SelectContent className="auth-select-content">
                    {districts.map((d) => (
                      <SelectItem key={d.value} value={d.value} className="auth-select-item">
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <NumericInput
                  name="idNumber"
                  placeholder={t.step2.idNumber}
                  className="auth-input"
                  value={form.idNumber}
                  onValueChange={(_, v) => setField('idNumber', v)}
                />
              </div>
              <div>
                <Input
                  name="email"
                  type="email"
                  placeholder={t.step2.email}
                  className="auth-input"
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  onBlur={handleEmailBlur}
                />
              </div>
            </div>

            <div>
              <Textarea
                name="economicActivity"
                placeholder={t.step2.economicActivity}
                className="auth-textarea min-h-[4.5rem]"
                value={form.economicActivity}
                onChange={(e) => setField('economicActivity', e.target.value)}
              />
            </div>

            {error && (
              <p className="auth-hint-error-text text-xs font-medium mt-[-0.6rem]" role="alert">
                {error}
              </p>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-between mt-8">
          <button type="button" className="btn-secondary px-8" onClick={handleBack}>
            {t.back}
          </button>
          <button
            type="button"
            className="btn-primary px-8"
            onClick={step === 2 ? handleFinish : handleNext}
            disabled={step === 1 ? !idType : !isStep2Complete}
          >
            {step === 2 ? t.finish : t.next}
          </button>
        </div>
      </div>
    </div>
  );
}
