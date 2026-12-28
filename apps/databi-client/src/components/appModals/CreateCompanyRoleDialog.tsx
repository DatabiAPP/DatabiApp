'use client';

import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Info, ListChecks, ShieldCheck, ShieldPlus } from 'lucide-react';
import type { AuthorizationResource } from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import {
  createCompanyRole,
  getDelegableCompanyPermissionsCached,
  updateCompanyRole,
  type CompanyRolePermission,
  type CustomCompanyRole,
} from '@/api/authorizationService';
import { useAppSelector } from '@/hooks/useStore';
import ModalFooter from '@/components/appModals/ModalFooter';
import StandardModalContent from '@/components/appModals/StandardModalContent';
import {
  RolePermissionGroups,
  type RolePermissionGroup,
  type RolePermissionItem,
} from '@/components/authorization/RolePermissionGroups';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { StatItem } from '@/components/statItem';
import { TableState } from '@/components/tableState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getLocaleTexts } from '@/i18n';

const permissionKey = ({ resourceKey, actionKey }: Pick<CompanyRolePermission, 'resourceKey' | 'actionKey'>) =>
  JSON.stringify([resourceKey, actionKey]);

export default function CreateCompanyRoleDialog({
  companyId,
  companyName,
  role,
  preloadedPermissions,
  preloadedPermissionsError,
  trigger,
  onClose,
  onSaved,
}: {
  companyId: string;
  companyName?: string | null;
  role?: CustomCompanyRole;
  preloadedPermissions?: CompanyRolePermission[] | null;
  preloadedPermissionsError?: boolean;
  trigger: HTMLElement | null;
  onClose: () => void;
  onSaved: (role: CustomCompanyRole) => void;
}) {
  const { common, pages: { authorizationAdmin: text } } = getLocaleTexts();
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const sessionKey = useAppSelector(state => state.auth.session?.expiresAt);
  const scopeKey = currentUserId && sessionKey ? `${currentUserId}:${sessionKey}` : '';
  const formId = useId();
  const roleNameId = useId();
  const [name, setName] = useState(role?.name ?? '');
  const [permissions, setPermissions] = useState<CompanyRolePermission[] | null>(
    () => (preloadedPermissions !== undefined ? preloadedPermissions : null)
  );
  const [selected, setSelected] = useState(() => new Set(role?.permissions.map(permissionKey)));
  const [loadError, setLoadError] = useState(Boolean(preloadedPermissionsError));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const initialSelectedKeys = useMemo(
    () => new Set(role?.permissions.map(permissionKey) ?? []),
    [role]
  );
  const hasChanges = useMemo(() => {
    if (!role) return true;
    if (name.trim() !== role.name) return true;
    if (selected.size !== initialSelectedKeys.size) return true;
    for (const key of selected) {
      if (!initialSelectedKeys.has(key)) return true;
    }
    return false;
  }, [initialSelectedKeys, name, role, selected]);

  const chosen = useMemo(
    () => permissions?.filter(permission => selected.has(permissionKey(permission))) ?? [],
    [permissions, selected]
  );

  const permissionGroups = useMemo<RolePermissionGroup[]>(() => {
    const groups = new Map<AuthorizationResource, RolePermissionGroup>();
    for (const permission of permissions ?? []) {
      const existing = groups.get(permission.resourceKey) ?? {
        resourceKey: permission.resourceKey,
        actions: [],
      };
      existing.actions.push(permission.actionKey);
      groups.set(permission.resourceKey, existing);
    }
    return [...groups.values()];
  }, [permissions]);

  useEffect(() => {
    if (preloadedPermissions !== undefined && preloadedPermissions !== null) {
      setPermissions(preloadedPermissions);
      setLoadError(false);
      return;
    }
    if (preloadedPermissionsError) {
      setLoadError(true);
      return;
    }
    if (!scopeKey) return;
    const controller = new AbortController();
    setPermissions(null);
    setLoadError(false);
    getDelegableCompanyPermissionsCached(scopeKey, companyId, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setPermissions(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [companyId, preloadedPermissions, preloadedPermissionsError, scopeKey]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !name.trim() || !chosen.length || (role && !hasChanges)) return;
    setError(null);
    setSaving(true);
    try {
      const payload = { companyId, name: name.trim(), permissions: chosen };
      if (role) {
        await updateCompanyRole(role.key, payload);
        onSaved({ ...role, name: payload.name, permissions: chosen });
      } else {
        onSaved(await createCompanyRole(payload));
      }
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
      setSaving(false);
    }
  };

  const togglePermission = (item: RolePermissionItem, checked: boolean) => {
    const key = permissionKey(item);
    setSelected(current => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const subtitleLabel = role?.name ?? (name.trim() || companyName || text.roleScopeCustom);

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <StandardModalContent
        title={role ? text.editCompanyRole : text.createCompanyRole}
        description={
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle">
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex shrink-0" aria-label={text.subtitleRoleTooltip}>
                  <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">{text.subtitleRoleTooltip}</TooltipContent>
            </Tooltip>
            <span className="truncate">{subtitleLabel}</span>
          </span>
        }
        descriptionAction={
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-tooltip-info="true"
                aria-label={text.matrixWarning}
                className="inline-flex shrink-0 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Info className="size-4" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" align="end" className="max-w-xs whitespace-normal">
              {text.matrixWarning}
            </TooltipContent>
          </Tooltip>
        }
        icon={ShieldPlus}
        className="h-[90vh] max-h-[90vh]"
        bodyClassName="overflow-hidden"
        onCloseAutoFocus={event => {
          if (trigger) {
            event.preventDefault();
            trigger.focus();
          }
        }}
        footer={
          <ModalFooter
            leadingContent={
              <StatItem icon={ListChecks} iconTooltip={text.footerSelectedPermissionsTooltip}>
                {chosen.length}
              </StatItem>
            }
            primaryText={role ? common.save : common.create}
            primaryType="submit"
            primaryForm={formId}
            secondaryText={common.cancel}
            secondaryColor="danger"
            onSecondary={onClose}
            primaryDisabled={saving || !name.trim() || chosen.length === 0 || (role !== undefined && !hasChanges)}
            primaryLoading={saving}
            secondaryDisabled={saving}
          />
        }
      >
        <form id={formId} onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="flex shrink-0 flex-col">
            <SubseccionTitleGroup ordinal={1} title={text.companyRoleName} />
            <Input
              id={roleNameId}
              aria-label={text.companyRoleName}
              placeholder={text.companyRoleNamePlaceholder}
              required
              maxLength={100}
              disabled={saving}
              value={name}
              onChange={event => setName(event.target.value)}
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col border-t border-border pt-4">
            {loadError ? (
              <>
                <SubseccionTitleGroup ordinal={2} title={text.delegablePermissions} />
                <Alert variant="destructive">
                  <AlertDescription>{text.delegablePermissionsLoadError}</AlertDescription>
                </Alert>
              </>
            ) : permissions === null ? (
              <>
                <SubseccionTitleGroup ordinal={2} title={text.delegablePermissions} />
                <div role="status" aria-busy="true" className="flex min-h-0 flex-1 rounded-lg border">
                  <TableState
                    icon={<Spinner className="size-8 text-muted-foreground" />}
                    text={text.loadingDelegablePermissions}
                    className="min-h-0 flex-1"
                  />
                </div>
              </>
            ) : permissions.length === 0 ? (
              <>
                <SubseccionTitleGroup ordinal={2} title={text.delegablePermissions} />
                <p className="text-sm text-muted-foreground">{text.noDelegablePermissions}</p>
              </>
            ) : (
              <RolePermissionGroups
                groups={permissionGroups}
                selectedKeys={selected}
                getPermissionKey={permissionKey}
                onToggle={togglePermission}
                onSelectAll={items => {
                  setSelected(current => {
                    const next = new Set(current);
                    for (const item of items) next.add(permissionKey(item));
                    return next;
                  });
                }}
                onClearAll={items => {
                  setSelected(current => {
                    const next = new Set(current);
                    for (const item of items) next.delete(permissionKey(item));
                    return next;
                  });
                }}
                disabled={saving}
                idPrefix="custom-role-perm"
                headerLeading={<SubseccionTitleGroup ordinal={2} title={text.delegablePermissions} />}
              />
            )}
          </div>

          {error ? (
            <Alert variant="destructive" className="shrink-0">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </form>
      </StandardModalContent>
    </Dialog>
  );
}
