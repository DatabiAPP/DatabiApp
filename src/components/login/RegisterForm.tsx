'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { getLocaleTexts } from '@/i18n';
import Stepper from '@/components/databi/Stepper';

const locale = getLocaleTexts();
const t = locale.pages.register;

// TODO: reemplazar con fetch a la API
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

interface Step2FormState {
  name: string;
  phone: string;
  province: string;
  canton: string;
  district: string;
  idNumber: string;
  email: string;
  economicActivity: string;
}

const INITIAL_STEP2: Step2FormState = {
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
  const [form, setForm] = useState<Step2FormState>(INITIAL_STEP2);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target;
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'province') {
        next.canton = '';
        next.district = '';
      }
      if (name === 'canton') {
        next.district = '';
      }
      return next;
    });
  }

  function handleNext() {
    if (idType) setStep(2);
  }

  function handleBack() {
    if (step === 2) {
      setStep(1);
    } else {
      onBack();
    }
  }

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
          <div className="flex flex-col gap-3">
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
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Input
                name="name"
                placeholder={t.step2.name}
                className="auth-input"
                value={form.name}
                onChange={handleChange}
              />
              <Input
                name="phone"
                placeholder={t.step2.phone}
                className="auth-input"
                value={form.phone}
                onChange={handleChange}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <select
                name="province"
                className="auth-input auth-select"
                value={form.province}
                onChange={handleChange}
              >
                <option value="">{t.step2.province}</option>
                {MOCK_PROVINCES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                name="canton"
                className="auth-input auth-select"
                value={form.canton}
                onChange={handleChange}
                disabled={!form.province}
              >
                <option value="">{t.step2.canton}</option>
                {cantons.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                name="district"
                className="auth-input auth-select"
                value={form.district}
                onChange={handleChange}
                disabled={!form.canton}
              >
                <option value="">{t.step2.district}</option>
                {districts.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                name="idNumber"
                placeholder={t.step2.idNumber}
                className="auth-input"
                value={form.idNumber}
                onChange={handleChange}
              />
              <Input
                name="email"
                type="email"
                placeholder={t.step2.email}
                className="auth-input"
                value={form.email}
                onChange={handleChange}
              />
            </div>

            <textarea
              name="economicActivity"
              placeholder={t.step2.economicActivity}
              className="auth-textarea"
              value={form.economicActivity}
              onChange={handleChange}
              rows={3}
            />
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
            onClick={step === 2 ? () => {} : handleNext}
            disabled={step === 1 && !idType}
          >
            {step === 2 ? t.finish : t.next}
          </button>
        </div>
      </div>
    </div>
  );
}
