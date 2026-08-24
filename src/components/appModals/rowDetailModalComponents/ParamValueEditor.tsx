'use client';

import type React from 'react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ActionButton } from '@/components/ui/action-button';
import { Button } from '@/components/ui/button';
import { Plus, Trash2 } from 'lucide-react';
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
  categories?: string[];
  onChange: (value: unknown) => void;
  /** Persiste la categoría nueva de inmediato (no espera a "Guardar cambios"). */
  onCategoriesChange?: (categories: string[]) => Promise<void>;
  disabled?: boolean;
  error?: string;
}

/** Control de edición para params de tipo text/numeric_continuous/numeric_discrete/category. */
export function ParamValueEditor({
  vp,
  value,
  categories = vp.categories ?? [],
  onChange,
  onCategoriesChange,
  disabled,
  error,
}: Props) {
  const locale = getLocaleTexts();
  const ui = locale.pages.dataViewer.editParams;
  const categoryUi = locale.pages.parameters.modal.ui;
  const [newCategory, setNewCategory] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  // 'initializing' (Excel en proceso) y 'deleting' no admiten cambios seguros de status;
  // 'running'/'configuring'/'error' sí (el padre transiciona 'running' -> 'configuring' primero).
  const canAddCategory = vp.status !== 'initializing' && vp.status !== 'deleting';

  const addCategory = async () => {
    const category = newCategory.trim();
    if (!category || categories.includes(category) || !onCategoriesChange) return;

    setAddingCategory(true);
    try {
      await onCategoriesChange([...categories, category]);
      setNewCategory('');
    } catch {
      // el estado de error lo maneja el padre (toast); se conserva el texto para reintentar
    } finally {
      setAddingCategory(false);
    }
  };

  const removeCategory = async (categoryToRemove: string) => {
    if (!onCategoriesChange) return;

    setAddingCategory(true);
    try {
      await onCategoriesChange(categories.filter((category) => category !== categoryToRemove));
      if (value === categoryToRemove) onChange(null);
    } catch {
      return;
    } finally {
      setAddingCategory(false);
    }
  };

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
                {categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {onCategoriesChange && canAddCategory && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={categoryUi.removeCategoryButton}
                title={categoryUi.removeCategoryButton}
                disabled={!value || disabled || addingCategory}
                onClick={() => void removeCategory(String(value))}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
          {onCategoriesChange && !disabled && canAddCategory && (
            <div className="flex gap-2">
              <Input
                value={newCategory}
                placeholder={categoryUi.categoryNamePlaceholder}
                onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  void addCategory();
                }}
                disabled={addingCategory}
              />
              <ActionButton
                variant="outline"
                color="primary"
                icon={<Plus />}
                disabled={
                  addingCategory || !newCategory.trim() || categories.includes(newCategory.trim())
                }
                loading={addingCategory}
                onClick={() => void addCategory()}
                type="button"
              >
                {categoryUi.addCategoryButton}
              </ActionButton>
            </div>
          )}
          {onCategoriesChange && !disabled && !canAddCategory && (
            <p className="text-xs text-muted-foreground">{ui.categoriesLocked}</p>
          )}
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
