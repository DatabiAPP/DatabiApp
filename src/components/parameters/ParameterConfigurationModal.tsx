'use client';

import { useEffect, useMemo, useState } from 'react';
import { Database, Plus, Sliders, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import { getParameterPresentation } from '@/i18n/sourceAliases';
import { updateVirtualParam } from '@/api/virtualParamService';
import { updateParameter } from '@/store/parameterSlice';
import { useAppDispatch } from '@/hooks/useStore';
import { useDeleteParameter } from '@/hooks/useDeleteParameter';
import ConfirmModal from '@/components/appModals/ConfirmModal';
import ParameterModal from '@/components/appModals/ParameterModal';
import { ParameterModalMode } from '@/types/parameterModal';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

export interface ParameterGroup {
  key: string;
  tableName: string;
  tableLabel: string;
  dataSourceName: string;
  dataSourceOrigin?: string | number;
  parameters: VirtualParam[];
}

interface ParameterConfigurationModalProps {
  group: ParameterGroup | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function CategoryEditor({ parameter }: { parameter: VirtualParam }) {
  const dispatch = useAppDispatch();
  const locale = getLocaleTexts();
  const ui = locale.pages.parameters.modal.ui;
  const [categories, setCategories] = useState(parameter.categories ?? []);
  const [newCategory, setNewCategory] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCategories(parameter.categories ?? []);
  }, [parameter.categories]);

  const persist = async (nextCategories: string[]) => {
    setSaving(true);
    try {
      const updated = await updateVirtualParam(parameter.id, { categories: nextCategories });
      setCategories(updated.categories ?? nextCategories);
      dispatch(updateParameter(updated));
    } finally {
      setSaving(false);
    }
  };

  const addCategory = async () => {
    const value = newCategory.trim();
    if (!value || categories.includes(value)) return;
    await persist([...categories, value]);
    setNewCategory('');
  };

  const removeCategory = async (value: string) => {
    await persist(categories.filter((category) => category !== value));
    if (selectedCategory === value) setSelectedCategory('');
  };

  return (
    <div className="flex flex-col gap-2">
      <Label>{ui.categoriesLabel}</Label>
      <div className="flex min-w-0 rounded-md border border-input focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/50 focus-within:ring-inset">
        <Input
          value={newCategory}
          placeholder={ui.categoryNamePlaceholder}
          onChange={(event) => setNewCategory(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void addCategory();
            }
          }}
          disabled={saving}
          className="rounded-r-none border-0 shadow-none focus-visible:ring-0"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={ui.addCategoryButton}
          title={ui.addCategoryButton}
          disabled={!newCategory.trim() || saving}
          onClick={() => void addCategory()}
          className="rounded-none"
        >
          <Plus className="size-4" />
        </Button>
        <Select value={selectedCategory} onValueChange={setSelectedCategory} disabled={saving}>
          <SelectTrigger className="w-44 rounded-l-none border-0 border-l shadow-none focus-visible:ring-0">
            <SelectValue placeholder={ui.defaultValuePlaceholderCategory} />
          </SelectTrigger>
          <SelectContent>
            {categories.map((category) => (
              <SelectItem key={category} value={category}>
                {category}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => (
            <span key={category} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs">
              {category}
              <button
                type="button"
                className="text-muted-foreground hover:text-destructive"
                aria-label={`${ui.removeCategoryButton}: ${category}`}
                onClick={() => void removeCategory(category)}
                disabled={saving}
              >
                <Trash2 className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ParameterConfigurationModal({
  group,
  open,
  onOpenChange,
}: ParameterConfigurationModalProps) {
  const locale = getLocaleTexts();
  const modal = locale.pages.parameters.modal;
  const { remove } = useDeleteParameter();
  const [deleteId, setDeleteId] = useState<string>();
  const [editParam, setEditParam] = useState<VirtualParam>();
  const [visibleParameters, setVisibleParameters] = useState<VirtualParam[]>([]);

  useEffect(() => {
    setVisibleParameters(group?.parameters ?? []);
  }, [group?.key, group?.parameters]);

  const sortedParameters = useMemo(
    () => [...visibleParameters].sort((a, b) => a.name.localeCompare(b.name)),
    [visibleParameters]
  );

  if (!group) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden w-[95vw] sm:w-full general-modal-container">
          <DialogHeader>
            <DialogTitle className="sr-only">{group.tableLabel}</DialogTitle>
            <SeccionTitleGroup
              title={group.tableLabel}
              description={`${group.dataSourceName} · ${group.tableName}`}
              Icon={Database}
            />
          </DialogHeader>
          <div className="flex flex-col gap-4">
            {sortedParameters.map((parameter) => {
              const presentation = getParameterPresentation(
                group.dataSourceOrigin,
                parameter.tableName,
                parameter.name
              );
              const typeLabel =
                (modal.types as Record<string, string>)[String(parameter.parameterType)] ??
                String(parameter.parameterType);
              return (
                <div key={parameter.id} className="rounded-md border p-4">
                  <div className="flex items-start gap-3">
                    <Sliders className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{presentation.name ?? parameter.name}</p>
                      <p className="text-xs text-muted-foreground">{typeLabel}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setEditParam(parameter)} aria-label={`${modal.editTitle}: ${parameter.name}`}>
                        <Sliders className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteId(parameter.id)} aria-label={`${locale.pages.parameters.ariaLabels.delete}: ${parameter.name}`}>
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  {String(parameter.parameterType) === 'category' && <CategoryEditor parameter={parameter} />}
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmModal
        open={Boolean(deleteId)}
        onOpenChange={(nextOpen) => !nextOpen && setDeleteId(undefined)}
        onConfirm={async () => {
          if (deleteId) {
            await remove(deleteId);
            setVisibleParameters((current) => current.filter((parameter) => parameter.id !== deleteId));
          }
          setDeleteId(undefined);
        }}
        title={locale.common.confirmModal.title}
        description={locale.common.confirmModal.deleteDescription}
      />

      <ParameterModal
        mode={ParameterModalMode.Edit}
        parameterId={editParam?.id}
        parameterData={editParam}
        open={Boolean(editParam)}
        onOpenChange={(nextOpen) => !nextOpen && setEditParam(undefined)}
      />
    </>
  );
}