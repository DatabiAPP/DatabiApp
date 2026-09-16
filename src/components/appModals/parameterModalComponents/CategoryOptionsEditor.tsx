'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ActionButton } from '@/components/ui/action-button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import type { getLocaleTexts } from '@/i18n';

type ModalUI = NonNullable<ReturnType<typeof getLocaleTexts>['pages']['parameters']['modal']['ui']>;

interface Props {
  categories: string[];
  onChange: (categories: string[]) => void;
  disabled?: boolean;
  ui: ModalUI;
  showLabel?: boolean;
}

function CategoryOptionsEditor({
  categories,
  onChange,
  disabled = false,
  ui,
  showLabel = true,
}: Props) {
  const [inputValue, setInputValue] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState('');

  const handleAdd = () => {
    const trimmed = inputValue.trim();
    if (!trimmed || categories.includes(trimmed)) return;
    onChange([...categories, trimmed]);
    setInputValue('');
  };

  const handleRemove = (index: number) => {
    onChange(categories.filter((_, i) => i !== index));
  };

  const startEditing = (index: number) => {
    setEditingIndex(index);
    setEditingValue(categories[index] ?? '');
  };

  const cancelEditing = () => {
    setEditingIndex(null);
    setEditingValue('');
  };

  const saveEditing = () => {
    if (editingIndex === null) return;
    const trimmed = editingValue.trim();
    if (
      !trimmed ||
      categories.some((category, index) => index !== editingIndex && category === trimmed)
    )
      return;
    onChange(categories.map((category, index) => (index === editingIndex ? trimmed : category)));
    cancelEditing();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  };

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveEditing();
    }
    if (e.key === 'Escape') cancelEditing();
  };

  return (
    <div className="flex flex-col gap-2">
      {showLabel && <Label>{ui.categoriesLabel}</Label>}

      <div className="flex gap-2">
        <Input
          aria-label={ui.categoryNameAriaLabel}
          placeholder={ui.categoryNamePlaceholder}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          className="flex-1"
          disabled={disabled}
        />
        <ActionButton
          variant="outline"
          color="primary"
          icon={<Plus />}
          disabled={disabled || !inputValue.trim()}
          onClick={handleAdd}
          type="button"
        >
          {ui.addCategoryButton}
        </ActionButton>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-col gap-2">
          {categories.map((cat, idx) => (
            <div key={idx} className="flex min-h-10 items-center gap-2 common-tag" data-edit-row>
              <div className="min-w-0 flex-1">
                {editingIndex === idx ? (
                  <Input
                    value={editingValue}
                    onChange={(e) => setEditingValue(e.target.value)}
                    onKeyDown={handleEditKeyDown}
                    onBlur={(event) => {
                      const row = event.currentTarget.closest('[data-edit-row]');
                      if (!row?.contains(event.relatedTarget as Node | null)) cancelEditing();
                    }}
                    className="h-8 w-full border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                    autoFocus
                    disabled={disabled}
                  />
                ) : (
                  <span className="block truncate text-sm" title={cat}>
                    {cat}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {editingIndex === idx ? (
                  <>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={saveEditing}
                          className="h-7 w-7 p-0"
                          aria-label={`${ui.saveCategoryElement}: ${cat}`}
                          disabled={disabled}
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{ui.saveCategoryElement}</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={cancelEditing}
                          className="h-7 w-7 p-0"
                          aria-label={`${ui.cancelCategoryElementEdit}: ${cat}`}
                          disabled={disabled}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{ui.cancelCategoryElementEdit}</TooltipContent>
                    </Tooltip>
                  </>
                ) : (
                  <>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => startEditing(idx)}
                          className="h-7 w-7 p-0 text-muted-foreground"
                          aria-label={`${ui.editCategoryElement}: ${cat}`}
                          disabled={disabled}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{ui.editCategoryElement}</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemove(idx)}
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                          aria-label={`${ui.removeCategoryButton}: ${cat}`}
                          disabled={disabled}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{ui.removeCategoryButton}</TooltipContent>
                    </Tooltip>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default CategoryOptionsEditor;
