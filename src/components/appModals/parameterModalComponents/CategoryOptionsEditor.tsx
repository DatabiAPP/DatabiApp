'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/ui/action-button';

import type { getLocaleTexts } from '@/i18n';

type ModalUI = NonNullable<ReturnType<typeof getLocaleTexts>['pages']['parameters']['modal']['ui']>;

interface Props {
  categories: string[];
  onChange: (categories: string[]) => void;
  disabled?: boolean;
  ui: ModalUI;
}

function CategoryOptionsEditor({ categories, onChange, disabled = false, ui }: Props) {
  const [inputValue, setInputValue] = useState('');

  const handleAdd = () => {
    const trimmed = inputValue.trim();
    if (!trimmed || categories.includes(trimmed)) return;
    onChange([...categories, trimmed]);
    setInputValue('');
  };

  const handleRemove = (index: number) => {
    onChange(categories.filter((_, i) => i !== index));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Label>{ui.categoriesLabel}</Label>

      {!disabled && (
        <div className="flex gap-2">
          <Input
            placeholder={ui.categoryNamePlaceholder}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1"
          />
          <ActionButton
            variant="outline"
            color="primary"
            icon={<Plus />}
            disabled={!inputValue.trim()}
            onClick={handleAdd}
            type="button"
          >
            {ui.addCategoryButton}
          </ActionButton>
        </div>
      )}

      {categories.length > 0 && (
        <div className="flex flex-col gap-2">
          {categories.map((cat, idx) => (
            <div key={idx} className="flex items-center common-tag ">
              <span className="flex-1 text-sm">{cat}</span>
              {!disabled && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemove(idx)}
                  className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                  aria-label={ui.removeCategoryButton}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default CategoryOptionsEditor;
