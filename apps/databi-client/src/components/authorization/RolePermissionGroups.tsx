'use client';

import { useDeferredValue, useId, useMemo, useState, type ReactNode } from 'react';
import { Lock, SearchX } from 'lucide-react';
import type { AuthorizationAction, AuthorizationResource } from '@ikxvxn/databi-sharedtypes';
import { EmptyState } from '@/components/emptyState';
import { SearchInput } from '@/components/searchInput';
import { SelectionActionButtons } from '@/components/selectionActionButtons';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getLocaleTexts } from '@/i18n';

export interface RolePermissionGroup {
  resourceKey: AuthorizationResource;
  actions: AuthorizationAction[];
  locked?: boolean;
}

export interface RolePermissionItem {
  resourceKey: AuthorizationResource;
  actionKey: AuthorizationAction;
}

export interface RolePermissionGroupsProps {
  groups: RolePermissionGroup[];
  selectedKeys: Set<string>;
  getPermissionKey?: (item: RolePermissionItem) => string;
  onToggle: (item: RolePermissionItem, checked: boolean) => void;
  onSelectAll?: (items: RolePermissionItem[]) => void;
  onClearAll?: (items: RolePermissionItem[]) => void;
  disabled?: boolean;
  readOnly?: boolean;
  idPrefix?: string;
  ariaLabelPrefix?: string;
  headerTitle?: string;
  headerLeading?: ReactNode;
}

const defaultPermissionKey = ({ resourceKey, actionKey }: RolePermissionItem) =>
  `${resourceKey}:${actionKey}`;

export function RolePermissionGroups({
  groups,
  selectedKeys,
  getPermissionKey = defaultPermissionKey,
  onToggle,
  onSelectAll,
  onClearAll,
  disabled = false,
  readOnly = false,
  idPrefix,
  ariaLabelPrefix,
  headerTitle,
  headerLeading,
}: RolePermissionGroupsProps) {
  const autoId = useId();
  const prefix = idPrefix ?? autoId;
  const { common, pages: { authorizationAdmin: text } } = getLocaleTexts();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const normalizedSearch = deferredSearch.trim().toLocaleLowerCase();

  const filteredGroups = useMemo(() => {
    if (!normalizedSearch) return groups;
    return groups
      .map(group => {
        const resourceLabel = (text.resources[group.resourceKey] ?? group.resourceKey).toLocaleLowerCase();
        if (resourceLabel.includes(normalizedSearch)) return group;
        const matchingActions = group.actions.filter(action =>
          (text.actions[action] ?? action).toLocaleLowerCase().includes(normalizedSearch)
        );
        return matchingActions.length > 0 ? { ...group, actions: matchingActions } : null;
      })
      .filter((group): group is RolePermissionGroup => group !== null);
  }, [groups, normalizedSearch, text.actions, text.resources]);

  const unlockedVisibleItems = useMemo(
    () =>
      filteredGroups.flatMap(group =>
        group.locked
          ? []
          : group.actions.map(actionKey => ({
              resourceKey: group.resourceKey,
              actionKey,
            }))
      ),
    [filteredGroups]
  );

  const selectedVisibleCount = useMemo(
    () => unlockedVisibleItems.filter(item => selectedKeys.has(getPermissionKey(item))).length,
    [getPermissionKey, selectedKeys, unlockedVisibleItems]
  );

  const allSelected =
    unlockedVisibleItems.length > 0 && selectedVisibleCount === unlockedVisibleItems.length;
  const controlsDisabled = disabled || readOnly;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-col">
        {headerLeading}
        <div className="flex flex-wrap items-end justify-between gap-2">
          {headerTitle ? <span className="text-sm font-medium">{headerTitle}</span> : null}
          <div className="flex min-w-0 flex-1 items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Label htmlFor={`${prefix}-search`}>{text.searchPermissionsLabel}</Label>
              <SearchInput
                id={`${prefix}-search`}
                type="search"
                value={search}
                onChange={setSearch}
                placeholder={text.searchPermissionsPlaceholder}
                ariaLabel={text.searchPermissionsLabel}
                clearAriaLabel={common.ariaLabels.clearSearch}
                className="min-w-0 flex-1"
                disabled={disabled}
              />
            </div>
            {!readOnly && onSelectAll && onClearAll && unlockedVisibleItems.length > 0 ? (
              <SelectionActionButtons
                selectAllLabel={text.selectAllPermissions}
                clearLabel={text.clearAllPermissions}
                selectAllDisabled={controlsDisabled || allSelected}
                clearDisabled={controlsDisabled || selectedVisibleCount === 0}
                onSelectAll={() => onSelectAll(unlockedVisibleItems)}
                onClear={() => onClearAll(unlockedVisibleItems)}
              />
            ) : null}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 pb-4">
        {filteredGroups.length === 0 ? (
          <div className="flex min-h-40 h-full items-center justify-center rounded-lg border">
            <EmptyState icon={<SearchX />} text={text.noMatchingPermissions} />
          </div>
        ) : (
          <div className="grid content-start gap-3 sm:grid-cols-2">
            {filteredGroups.map(group => {
              const resourceLabel = text.resources[group.resourceKey] ?? group.resourceKey;
              const isWide = group.actions.length > 6 || group.resourceKey === 'organization';
              return (
                <div
                  key={group.resourceKey}
                  className={`flex flex-col gap-2 rounded-lg border bg-card p-3 ${
                    isWide ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div className="flex h-5 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{resourceLabel}</span>
                    </div>
                    {group.locked ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            className="inline-flex shrink-0 text-muted-foreground"
                            aria-label={text.protectedPermission}
                          >
                            <Lock className="size-3.5" aria-hidden="true" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top">{text.protectedPermission}</TooltipContent>
                      </Tooltip>
                    ) : null}
                  </div>
                  <div className={isWide ? 'grid grid-cols-1 gap-2 sm:grid-cols-2' : 'flex flex-col gap-2'}>
                    {group.actions.map(actionKey => {
                      const item: RolePermissionItem = {
                        resourceKey: group.resourceKey,
                        actionKey,
                      };
                      const key = getPermissionKey(item);
                      const actionLabel = text.actions[actionKey] ?? actionKey;
                      const checkboxId = `${prefix}-${group.resourceKey}-${actionKey}`;
                      const ariaLabel = ariaLabelPrefix
                        ? `${ariaLabelPrefix}: ${resourceLabel} — ${actionLabel}`
                        : `${resourceLabel} — ${actionLabel}`;
                      return (
                        <div key={key} className="flex items-center gap-2">
                          <Checkbox
                            id={checkboxId}
                            checked={selectedKeys.has(key)}
                            disabled={controlsDisabled || Boolean(group.locked)}
                            aria-label={ariaLabel}
                            onChange={event => onToggle(item, event.target.checked)}
                          />
                          <Label htmlFor={checkboxId} className="cursor-pointer font-normal">
                            {actionLabel}
                          </Label>
                          {group.locked ? (
                            <span className="sr-only">{text.protectedPermission}</span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
