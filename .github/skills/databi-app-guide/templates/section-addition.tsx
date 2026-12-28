'use client';

/**
 * Canonical DATABI blueprint — Incremental new section added inside an existing host Card
 * (without rewriting unrelated legacy blocks). Features balanced SubseccionTitleGroup,
 * static label rendering + SkeletonTransition only on server data, Switch toggle,
 * mutually exclusive Select filtering, and dirty-state gated Save CTA via useHasChanges.
 */

import { useEffect, useMemo, useRef } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useHasChanges } from '@/hooks/useHasChanges';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { ActionButton } from '@/components/ui/action-button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';

interface ExampleSectionAdditionProps {
  canRead: boolean;
  canUpdate: boolean;
  loading: boolean;
  availableOptions: { value: string; label: string; alreadyUsed?: boolean }[];
  value: string;
  enabled: boolean;
  saving?: boolean;
  onValueChange: (next: string) => void;
  onEnabledChange: (next: boolean) => void;
  onSave?: () => Promise<void> | void;
  labels: {
    sectionTitle: string;
    toggleLabel: string;
    selectLabel: string;
    selectPlaceholder: string;
    save: string;
  };
}

export function ExampleSectionAddition({
  canRead,
  canUpdate,
  loading,
  availableOptions,
  value,
  enabled,
  saving = false,
  onValueChange,
  onEnabledChange,
  onSave,
  labels,
}: ExampleSectionAdditionProps) {
  const draftState = useMemo(() => ({ value, enabled }), [value, enabled]);
  const { hasChanges, setOriginal, resetOriginal } = useHasChanges(draftState);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (loading) {
      hydratedRef.current = false;
      resetOriginal();
      return;
    }
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      setOriginal(draftState);
    }
  }, [loading, draftState, setOriginal, resetOriginal]);

  const handleSave = async () => {
    if (!onSave || !hasChanges || loading || saving) return;
    await onSave();
    setOriginal(draftState);
  };

  if (!canRead) return null;

  // Hide already-used mutually exclusive options instead of rendering them disabled
  const visibleOptions = availableOptions.filter(
    (option) => option.value === value || !option.alreadyUsed
  );

  return (
    <>
      <Separator />
      <section className="grid min-w-0 gap-4 [&>[data-slot=subsection-title]]:mb-1">
        <SubseccionTitleGroup
          title={labels.sectionTitle}
          Icon={SlidersHorizontal}
          balancedSpacing
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
            {/* Static label renders immediately; never skeletonize static text */}
            <Label htmlFor="new-section-switch" className="font-normal">
              {labels.toggleLabel}
            </Label>
            <SkeletonTransition
              loading={loading}
              skeleton={<Skeleton className="h-5 w-9 rounded-full" />}
            >
              <Switch
                id="new-section-switch"
                checked={enabled}
                disabled={!canUpdate || saving}
                onCheckedChange={onEnabledChange}
              />
            </SkeletonTransition>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex h-5 items-center">
              <Label htmlFor="new-section-select">{labels.selectLabel}</Label>
            </div>
            <SkeletonTransition
              loading={loading}
              skeleton={<Skeleton className="h-9 w-full" />}
            >
              <Select
                value={value}
                disabled={!canUpdate || saving}
                onValueChange={onValueChange}
              >
                <SelectTrigger id="new-section-select">
                  <SelectValue placeholder={labels.selectPlaceholder} />
                </SelectTrigger>
                <SelectContent>
                  {visibleOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SkeletonTransition>
          </div>
        </div>

        {/* If this section is the last block in a Card without an outer shared footer, anchor 1-word CTA */}
        {canUpdate && onSave && (
          <div className="mt-auto flex justify-end border-t border-border pt-4">
            <ActionButton
              type="button"
              variant="primary"
              loading={saving}
              disabled={loading || saving || !hasChanges}
              onClick={() => void handleSave()}
            >
              {labels.save}
            </ActionButton>
          </div>
        )}
      </section>
    </>
  );
}
