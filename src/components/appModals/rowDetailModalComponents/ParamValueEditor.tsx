'use client';

import type React from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getLocaleTexts } from '@/i18n';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

interface Props {
  vp: VirtualParam;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  error?: string;
}

/** Control de edición para params de tipo text/numeric_continuous/numeric_discrete/category. */
export function ParamValueEditor({
  vp,
  value,
  onChange,
  disabled,
  error,
}: Props) {
  const locale = getLocaleTexts();
  const ui = locale.pages.dataViewer.editParams;

  let control: React.ReactNode;

  switch (vp.parameterType) {
    case 'text':
      control =
        vp.name === 'observations' ? (
          <Textarea
            value={(value as string | undefined) ?? ''}
            placeholder={ui.textPlaceholder}
            rows={5}
            className="min-h-32 resize-y"
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        ) : (
          <Input
            type="text"
            value={(value as string | undefined) ?? ''}
            placeholder={ui.textPlaceholder}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        );
      break;

    case 'numeric_continuous':
      control = (
        <Input
          type="number"
          step="any"
          value={(value as number | string | undefined) ?? ''}
          placeholder={ui.numContinuousPlaceholder}
          onChange={(e) => onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
          disabled={disabled}
        />
      );
      break;

    case 'numeric_discrete':
      control = (
        <Input
          type="number"
          min={0}
          max={vp.discreteCount}
          value={(value as number | string | undefined) ?? ''}
          placeholder={ui.numDiscretePlaceholder.replace('{max}', String(vp.discreteCount ?? ''))}
          onChange={(e) =>
            onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))
          }
          disabled={disabled}
        />
      );
      break;

    case 'category':
      control = (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Select
              value={(value as string | undefined) ?? ''}
              onValueChange={(v) => onChange(v === '' ? undefined : v)}
              disabled={disabled}
            >
              <SelectTrigger className="flex-1">
                <SelectValue placeholder={ui.categoryPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {(vp.categories ?? []).map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      );
      break;

    default:
      return null;
  }

  return (
    <div className="flex flex-col gap-1">
      {control}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export default ParamValueEditor;
