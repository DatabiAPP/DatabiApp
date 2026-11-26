'use client';

import type { PasswordCheck, PasswordStrength } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';
import { cn } from '@/lib/utils';

interface PasswordStrengthMeterProps {
  password: string;
  check: PasswordCheck;
  strength: PasswordStrength;
  tone?: 'dark' | 'light';
}

const SEGMENTS: Record<PasswordStrength, { filled: number; color: string }> = {
  weak: { filled: 1, color: 'bg-red-500' },
  fair: { filled: 2, color: 'bg-amber-400' },
  strong: { filled: 3, color: 'bg-green-500' },
};

export default function PasswordStrengthMeter({
  password,
  check,
  strength,
  tone = 'dark',
}: PasswordStrengthMeterProps) {
  const t = getLocaleTexts().pages.register.step3;
  const mutedTextClass = tone === 'light' ? 'text-muted-foreground' : 'text-gray-400';
  const labelTextClass = tone === 'light' ? 'text-foreground' : 'text-gray-300';
  const trackClass = tone === 'light' ? 'bg-muted' : 'bg-white/15';

  if (!password) {
    return <p className={`text-xs ${mutedTextClass}`}>{t.passwordHint}</p>;
  }

  const { filled, color } = SEGMENTS[strength];

  return (
    <div className="flex flex-col gap-1.5" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {[1, 2, 3].map((segment) => (
            <div
              key={segment}
              className={cn('h-1.5 flex-1 rounded-full', trackClass, segment <= filled && color)}
            />
          ))}
        </div>
        <span className={`text-xs ${labelTextClass}`}>
          {t.passwordStrength.label}: {t.passwordStrength[strength]}
        </span>
      </div>
      {check.failed.length > 0 && (
        <ul className={`list-disc pl-4 text-xs ${mutedTextClass}`}>
          {check.failed.map((rule) => (
            <li key={rule}>{t.passwordRules[rule]}</li>
          ))}
        </ul>
      )}
    </div>
  );
}