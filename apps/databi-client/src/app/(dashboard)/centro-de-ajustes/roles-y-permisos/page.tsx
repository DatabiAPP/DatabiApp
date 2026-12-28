'use client';

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Building2,
  FilterX,
  Info,
  KeyRound,
  Pencil,
  SearchX,
  ShieldCheck,
  ShieldPlus,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  type AuthorizationGrant,
  type AuthorizationPolicyResponse,
  type CompanyRoleAssignment,
} from '@ikxvxn/databi-sharedtypes';
import {
  deleteCompanyRole,
  getAccountCapabilitiesCached,
  getAuthorizationPolicy,
  getCompanyAssignments,
  getCompanyRolesCached,
  getDelegableCompanyPermissionsCached,
  invalidateCompanyRolesCache,
  updateAuthorizationPolicy,
  type CompanyRolePermission,
  type CustomCompanyRole,
  type HierarchicalAuthorizationRole,
} from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import { getCompanies } from '@/api/companyService';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import CreateCompanyRoleDialog from '@/components/appModals/CreateCompanyRoleDialog';
import ModalFooter from '@/components/appModals/ModalFooter';
import StandardModalContent from '@/components/appModals/StandardModalContent';
import {
  RolePermissionGroups,
  type RolePermissionGroup,
  type RolePermissionItem,
} from '@/components/authorization/RolePermissionGroups';
import { DataPagination } from '@/components/dataPagination';
import { EmptyState } from '@/components/emptyState';
import { EntityListCard } from '@/components/entityListCard';
import { FilterSelect } from '@/components/filters/FilterSelect';
import { SearchInput } from '@/components/searchInput';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { StatItem } from '@/components/statItem';
import { ActionButton } from '@/components/ui/action-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { StatusConfig } from '@/config/pagesSchema';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { getEntityId } from '@/lib/utils';
import { selectAuthzInvalidationTick } from '@/store/authzSlice';
import {
  selectCompanyNameById,
  selectCurrentCompanyId,
  upsertCompanies,
} from '@/store/authSlice';

type RoleScope = 'global' | 'custom';
type ScopeFilter = '' | RoleScope;

interface UnifiedRoleItem {
  id: string;
  name: string;
  roleKey: string;
  scope: RoleScope;
  permissionCount?: number;
  memberCount?: number;
  customRole?: CustomCompanyRole;
  globalRoleKey?: string;
}

const SKELETON_COUNT = 5;
const ROLES_PER_PAGE = 10;

const UNIFORM_ROLE_STATUS: StatusConfig = {
  label: '',
  variant: 'outline',
  bgColor: 'bg-[var(--databi-primary)]',
  iconColor: 'text-white',
  icon: ShieldCheck,
};

const grantKey = (grant: AuthorizationGrant) =>
  `${grant.roleKey}:${grant.resourceKey}:${grant.actionKey}`;

const resourceActionKey = (item: RolePermissionItem) =>
  `${item.resourceKey}:${item.actionKey}`;

function readInitialScopeFilter(): ScopeFilter {
  if (typeof window === 'undefined') return '';
  const tab = new URLSearchParams(window.location.search).get('tab');
  if (tab === 'personalizados') return 'custom';
  return '';
}

export default function RolesYPermisosPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.authorizationAdmin;
  const common = locale.common;
  const searchInputId = useId();
  const scopeSelectId = useId();
  const dispatch = useAppDispatch();
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  const companyId = useAppSelector(selectCurrentCompanyId);
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const sessionKey = useAppSelector(state => state.auth.session?.expiresAt);
  const companyNameFromStore = useAppSelector(state =>
    companyId ? selectCompanyNameById(state, companyId) : null
  );
  const roleScopeKey = currentUserId && sessionKey ? `${currentUserId}:${sessionKey}` : '';
  const authzTick = useAppSelector(selectAuthzInvalidationTick);
  const companyIdRef = useRef(companyId);
  companyIdRef.current = companyId;

  const { status: permissionsStatus } = useCompanyPermissions();

  // Organization account capabilities (organization:manage_roles)
  const [capabilitiesState, setCapabilitiesState] = useState<{
    status: 'loading' | 'ready' | 'error';
    canManageRoles: boolean;
  }>({ status: 'loading', canManageRoles: false });

  // Company roles state
  const [customRolesStatus, setCustomRolesStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [companyRoles, setCompanyRoles] = useState<HierarchicalAuthorizationRole[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomCompanyRole[]>([]);
  const [delegablePermissions, setDelegablePermissions] = useState<CompanyRolePermission[] | null>(null);
  const [delegablePermissionsError, setDelegablePermissionsError] = useState(false);
  const [assignments, setAssignments] = useState<CompanyRoleAssignment[]>([]);
  const [fetchedCompanyName, setFetchedCompanyName] = useState<{ id: string; name: string } | null>(null);
  const companyName =
    companyNameFromStore ??
    (fetchedCompanyName && fetchedCompanyName.id === companyId ? fetchedCompanyName.name : null);
  void companyName;
  const [roleEditor, setRoleEditor] = useState<{ trigger: HTMLElement | null; role?: CustomCompanyRole } | null>(null);
  const [roleToDelete, setRoleToDelete] = useState<{ key: string; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Policy state (base company roles)
  const [policyStatus, setPolicyStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [policy, setPolicy] = useState<AuthorizationPolicyResponse | null>(null);
  const [draft, setDraft] = useState<AuthorizationGrant[]>([]);
  const [saving, setSaving] = useState(false);
  const [matrixError, setMatrixError] = useState<string | null>(null);
  const [editingRoleKey, setEditingRoleKey] = useState<string | null>(null);

  // Unified search, scope filter & pagination
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>(() => readInitialScopeFilter());
  const [currentPage, setCurrentPage] = useState(1);

  const canShowMatrix = capabilitiesState.status === 'ready' && capabilitiesState.canManageRoles;
  const canShowCustomRoles = canShowMatrix;
  const hasAnyScope = canShowMatrix;

  // Load account capabilities scoped to active company
  useEffect(() => {
    if (!roleScopeKey) {
      setCapabilitiesState({ status: 'loading', canManageRoles: false });
      return;
    }
    const controller = new AbortController();
    getAccountCapabilitiesCached(roleScopeKey, companyId ?? undefined, controller.signal)
      .then((capabilities) => {
        if (controller.signal.aborted) return;
        setCapabilitiesState({
          status: 'ready',
          canManageRoles: capabilities.canManageRoles,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCapabilitiesState({ status: 'error', canManageRoles: false });
        }
      });
    return () => controller.abort();
  }, [authzTick, companyId, roleScopeKey]);

  // Load active company name only on Redux cache miss
  useEffect(() => {
    setFetchedCompanyName(null);
    if (!companyId || !canShowMatrix || companyNameFromStore) return;
    const controller = new AbortController();
    getCompanies([companyId], controller.signal)
      .then(companies => {
        if (controller.signal.aborted) return;
        const name = companies.find(company => getEntityId(company) === companyId)?.name?.trim();
        if (name) {
          setFetchedCompanyName({ id: companyId, name });
          dispatchRef.current(upsertCompanies([{ id: companyId, name }]));
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [canShowMatrix, companyId, companyNameFromStore]);

  // Load company roles, delegable permissions & assignments when organization:manage_roles is granted
  useEffect(() => {
    setRoleEditor(null);
    setRoleToDelete(null);
    setDeleteError(null);
    setCompanyRoles([]);
    setCustomRoles([]);
    setDelegablePermissions(null);
    setDelegablePermissionsError(false);
    setAssignments([]);
    if (!companyId || !canShowCustomRoles || !roleScopeKey) {
      setCustomRolesStatus('idle');
      return;
    }
    const controller = new AbortController();
    setCustomRolesStatus('loading');
    Promise.all([
      getCompanyRolesCached(roleScopeKey, companyId, controller.signal),
      getCompanyAssignments(companyId, controller.signal).catch(() => []),
      getDelegableCompanyPermissionsCached(roleScopeKey, companyId, controller.signal).then(
        result => ({ ok: true as const, result }),
        () => ({ ok: false as const })
      ),
    ])
      .then(([availableRoles, currentAssignments, delegableResult]) => {
        if (controller.signal.aborted) return;
        setCompanyRoles(availableRoles);
        setCustomRoles(
          availableRoles.filter((role): role is CustomCompanyRole => role.permissions !== undefined)
        );
        if (delegableResult.ok) {
          setDelegablePermissions(delegableResult.result);
          setDelegablePermissionsError(false);
        } else {
          setDelegablePermissions(null);
          setDelegablePermissionsError(true);
        }
        setAssignments(currentAssignments);
        setCustomRolesStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setCustomRolesStatus('error');
      });
    return () => controller.abort();
  }, [authzTick, canShowCustomRoles, companyId, roleScopeKey, sessionKey]);

  // Load authorization policy when platform owner capability is present
  useEffect(() => {
    setPolicy(null);
    setDraft([]);
    setEditingRoleKey(null);
    setMatrixError(null);
    setCurrentPage(1);
    if (!canShowMatrix || !companyId) {
      setPolicyStatus('idle');
      return;
    }
    const controller = new AbortController();
    setPolicyStatus('loading');
    getAuthorizationPolicy(companyId, controller.signal)
      .then(current => {
        if (controller.signal.aborted) return;
        setPolicy(current);
        setDraft(current.grants);
        setPolicyStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setPolicyStatus('error');
      });
    return () => controller.abort();
  }, [authzTick, canShowMatrix, companyId]);

  const savedKeys = useMemo(() => new Set(policy?.grants.map(grantKey) ?? []), [policy]);
  const draftKeys = useMemo(() => new Set(draft.map(grantKey)), [draft]);
  const hasChanges =
    savedKeys.size !== draftKeys.size || [...savedKeys].some(key => !draftKeys.has(key));
  const currentRole = policy?.roles.find(role => role.key === editingRoleKey);
  const isEditingAdminRole = currentRole?.key === 'admin';
  const currentRoleSelectedKeys = useMemo(() => {
    if (!currentRole) return new Set<string>();
    return new Set(
      draft
        .filter(grant => grant.roleKey === currentRole.key)
        .map(grant => `${grant.resourceKey}:${grant.actionKey}`)
    );
  }, [currentRole, draft]);
  const activeRoleGrantCount = currentRoleSelectedKeys.size;
  const catalogGroups = useMemo<RolePermissionGroup[]>(
    () =>
      (policy?.catalog ?? []).map(entry => ({
        resourceKey: entry.resourceKey,
        actions: entry.actions,
        locked: false,
      })),
    [policy]
  );

  const availableScopeOptions = useMemo<RoleScope[]>(() => ['global', 'custom'], []);

  const effectiveScopeFilter: ScopeFilter =
    scopeFilter && availableScopeOptions.includes(scopeFilter) ? scopeFilter : '';

  const scopeOptionLabels: Record<RoleScope, string> = {
    global: text.roleScopeGlobal,
    custom: text.roleScopeCustom,
  };

  const unifiedRoles = useMemo<UnifiedRoleItem[]>(() => {
    const items: UnifiedRoleItem[] = [];
    const roleByKey = new Map(companyRoles.map(role => [role.key, role]));
    if (canShowMatrix && policy) {
      for (const role of policy.roles) {
        items.push({
          id: `global:${role.key}`,
          name: role.name,
          roleKey: role.key,
          scope: 'global',
          globalRoleKey: role.key,
          memberCount:
            roleByKey.get(role.key)?.memberCount ??
            assignments.filter(assignment => assignment.roleKey === role.key).length,
          permissionCount: policy.grants.filter(grant => grant.roleKey === role.key).length,
        });
      }
    } else if (canShowCustomRoles) {
      for (const role of companyRoles) {
        if (role.permissions !== undefined) continue;
        items.push({
          id: `global:${role.key}`,
          name: role.name,
          roleKey: role.key,
          scope: 'global',
          globalRoleKey: role.key,
          memberCount:
            role.memberCount ??
            assignments.filter(assignment => assignment.roleKey === role.key).length,
        });
      }
    }
    if (canShowCustomRoles) {
      for (const role of customRoles) {
        const memberCount =
          role.memberCount ??
          assignments.filter(assignment => assignment.roleKey === role.key).length;
        items.push({
          id: `custom:${role.key}`,
          name: role.name,
          roleKey: role.key,
          scope: 'custom',
          memberCount,
          permissionCount: role.permissions.length,
          customRole: role,
        });
      }
    }
    return items;
  }, [assignments, canShowCustomRoles, canShowMatrix, companyRoles, customRoles, policy]);

  const filteredRoles = useMemo(() => {
    const query = deferredSearch.trim().toLocaleLowerCase();
    return unifiedRoles.filter(item => {
      if (effectiveScopeFilter && item.scope !== effectiveScopeFilter) return false;
      if (!query) return true;
      return item.name.toLocaleLowerCase().includes(query);
    });
  }, [deferredSearch, effectiveScopeFilter, unifiedRoles]);

  const totalPages = Math.max(1, Math.ceil(filteredRoles.length / ROLES_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const pageRoles = useMemo(
    () => filteredRoles.slice((safePage - 1) * ROLES_PER_PAGE, safePage * ROLES_PER_PAGE),
    [filteredRoles, safePage]
  );

  const setRoleGrantChecked = (item: RolePermissionItem, checked: boolean) => {
    if (!currentRole || isEditingAdminRole) return;
    const target: AuthorizationGrant = {
      roleKey: currentRole.key,
      resourceKey: item.resourceKey,
      actionKey: item.actionKey,
    };
    const key = grantKey(target);
    setMatrixError(null);
    setDraft(current => {
      const exists = current.some(grant => grantKey(grant) === key);
      if (checked && !exists) return [...current, target];
      if (!checked && exists) return current.filter(grant => grantKey(grant) !== key);
      return current;
    });
  };

  const bulkSetRoleGrants = (items: RolePermissionItem[], checked: boolean) => {
    if (!currentRole || isEditingAdminRole || items.length === 0) return;
    const keysToChange = new Set(
      items.map(item =>
        grantKey({
          roleKey: currentRole.key,
          resourceKey: item.resourceKey,
          actionKey: item.actionKey,
        })
      )
    );
    setMatrixError(null);
    setDraft(current => {
      if (!checked) {
        return current.filter(grant => !keysToChange.has(grantKey(grant)));
      }
      const existing = new Set(current.map(grantKey));
      const additions = items
        .map(item => ({
          roleKey: currentRole.key,
          resourceKey: item.resourceKey,
          actionKey: item.actionKey,
        }))
        .filter(grant => !existing.has(grantKey(grant)));
      return [...current, ...additions];
    });
  };

  const closeRoleEditor = () => {
    setEditingRoleKey(null);
    setMatrixError(null);
    setDraft(policy?.grants ?? []);
  };

  const saveRolePermissions = async () => {
    if (!companyId || !policy || !hasChanges || saving) return;
    setSaving(true);
    setMatrixError(null);
    try {
      const updated = await updateAuthorizationPolicy({
        companyId,
        expectedRevision: policy.revision,
        grants: draft,
      });
      if (companyIdRef.current !== companyId) return;
      setPolicy(updated);
      setDraft(updated.grants);
      toast.success(text.matrixSaved);
      setEditingRoleKey(null);
    } catch (requestError: unknown) {
      if (companyIdRef.current !== companyId) return;
      setMatrixError(
        requestError instanceof ApiError && requestError.status === 409
          ? text.matrixConflict
          : requestError instanceof ApiError
            ? requestError.message
            : text.saveError
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmCustomRoleDeletion = async () => {
    if (!companyId || !roleToDelete) return false;
    const deletedKey = roleToDelete.key;
    setDeleteError(null);
    try {
      await deleteCompanyRole(companyId, deletedKey);
      invalidateCompanyRolesCache();
      setCompanyRoles(current => current.filter(role => role.key !== deletedKey));
      setCustomRoles(current => current.filter(role => role.key !== deletedKey));
      setPolicy(current =>
        current
          ? {
              ...current,
              roles: current.roles.filter(role => role.key !== deletedKey),
              grants: current.grants.filter(grant => grant.roleKey !== deletedKey),
            }
          : current
      );
      setDraft(current => current.filter(grant => grant.roleKey !== deletedKey));
      toast.success(text.companyRoleDeleted);
      return true;
    } catch (requestError: unknown) {
      setDeleteError(requestError instanceof ApiError ? requestError.message : text.saveError);
      return false;
    }
  };

  const isHydrating =
    capabilitiesState.status === 'loading' ||
    (Boolean(companyId) && (permissionsStatus === 'loading' || permissionsStatus === 'idle'));

  const isCustomLoading =
    canShowCustomRoles && (customRolesStatus === 'loading' || customRolesStatus === 'idle');
  const isPolicyLoading =
    canShowMatrix && (policyStatus === 'loading' || policyStatus === 'idle');
  const isListLoading = Boolean(companyId) && (isHydrating || isCustomLoading || isPolicyLoading);

  const accessError =
    !isHydrating &&
    !hasAnyScope &&
    (capabilitiesState.status === 'error' || permissionsStatus === 'error');
  const accessDenied = !isHydrating && !hasAnyScope && !accessError;
  const listLoadError =
    (canShowCustomRoles && !canShowMatrix && customRolesStatus === 'error') ||
    (canShowMatrix && !canShowCustomRoles && policyStatus === 'error') ||
    (canShowCustomRoles && canShowMatrix && customRolesStatus === 'error' && policyStatus === 'error');
  const partialLoadError =
    canShowCustomRoles &&
    canShowMatrix &&
    (customRolesStatus === 'error' || policyStatus === 'error') &&
    !listLoadError;

  const hasFilters = Boolean(search.trim() || effectiveScopeFilter);

  const emptyMessage = hasFilters ? text.noMatchingRoles : text.noRoles;

  const renderRoleCard = (item: UnifiedRoleItem) => {
    const isCustom = item.scope === 'custom' && Boolean(item.customRole);
    const isAdminRole = item.roleKey === 'admin';
    const memberCount = item.memberCount ?? 0;
    const inUse = memberCount > 0;

    const editDisabled = saving || (!isCustom && !canShowMatrix);
    const deleteDisabled = saving || isAdminRole || inUse || !canShowCustomRoles;

    const editTooltip = isAdminRole
      ? text.viewPermissions
      : !isCustom && !canShowMatrix
        ? text.cannotEditCompanyRole
        : text.editShort;
    const deleteTooltip = isAdminRole
      ? text.cannotDeleteAdminRole
      : !canShowCustomRoles
        ? text.cannotDeleteSystemRole
        : inUse
          ? text.companyRoleInUse
          : text.deleteRole;

    const metadataText = text.globalRoleMetadata;

    const MetadataIcon = Building2;

    const openCard = (trigger: HTMLElement | null = null) => {
      if (item.scope === 'global' && item.globalRoleKey) {
        if (!canShowMatrix) return;
        setDraft(policy?.grants ?? []);
        setMatrixError(null);
        setEditingRoleKey(item.globalRoleKey);
        return;
      }
      if (item.customRole) {
        setRoleEditor({ trigger, role: item.customRole });
      }
    };

    const editAriaLabel =
      item.scope === 'global'
        ? text.editRolePermissionsFor(item.name)
        : `${text.editCompanyRole}: ${item.name}`;

    const deleteAriaLabel = `${text.deleteRole}: ${item.name}`;

    return (
      <EntityListCard
        key={item.id}
        statusConfig={{ ...UNIFORM_ROLE_STATUS, label: item.name }}
        statusIcon={ShieldCheck}
        statusAriaLabel={item.name}
        ariaLabel={item.name}
        interactive={!editDisabled}
        onClick={editDisabled ? undefined : () => openCard(null)}
        rightContent={
          <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto sm:justify-end">
            <div className="flex items-center gap-2">
              {item.memberCount !== undefined ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                      aria-label={text.companyRoleMembers(memberCount)}
                    >
                      <span className="inline-flex size-5 items-center justify-center rounded-full bg-[var(--color-info)]">
                        <Users className="size-3 text-white" aria-hidden="true" />
                      </span>
                      <span>{memberCount}</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {text.companyRoleMembers(memberCount)}
                  </TooltipContent>
                </Tooltip>
              ) : null}
              {item.permissionCount !== undefined ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                      aria-label={text.customRolePermissionsCount(item.permissionCount)}
                    >
                      <span className="inline-flex size-5 items-center justify-center rounded-full bg-[var(--color-ok)]">
                        <KeyRound className="size-3 text-white" aria-hidden="true" />
                      </span>
                      <span>{item.permissionCount}</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {text.customRolePermissionsCount(item.permissionCount)}
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </div>
            <span className="mx-0.5 h-5 w-px bg-border sm:mx-1" aria-hidden="true" />
            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-primary hover:bg-primary/10 hover:text-primary"
                      aria-label={editAriaLabel}
                      disabled={editDisabled}
                      onClick={event => {
                        event.stopPropagation();
                        openCard(event.currentTarget);
                      }}
                    >
                      <Pencil className="icon-sm" aria-hidden="true" />
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs whitespace-normal">
                  {editTooltip}
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      aria-label={deleteAriaLabel}
                      disabled={deleteDisabled}
                      onClick={event => {
                        event.stopPropagation();
                        setDeleteError(null);
                        setRoleToDelete({ key: item.roleKey, name: item.name });
                      }}
                    >
                      <Trash2 className="icon-sm" aria-hidden="true" />
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs whitespace-normal">
                  {deleteTooltip}
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        }
      >
        <div className="min-w-0">
          <h3 className="truncate text-sm font-normal">{item.name}</h3>
          <StatItem icon={MetadataIcon} iconTooltip={text.subtitleScopeTooltip}>
            {metadataText}
          </StatItem>
        </div>
      </EntityListCard>
    );
  };

  const activeModalRoleName = currentRole?.name ?? '';

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4 pb-20 md:pb-4">
      <SeccionTitleGroup
        title={text.rolesAndPermissionsTitle}
        description={text.rolesAndPermissionsDescription}
        Icon={ShieldCheck}
        action={
          canShowCustomRoles ? (
            <ActionButton
              responsive
              variant="primary"
              icon={<ShieldPlus />}
              aria-label={text.createCompanyRole}
              disabled={!companyId || customRolesStatus !== 'ready'}
              onClick={event => setRoleEditor({ trigger: event.currentTarget })}
            >
              {common.create}
            </ActionButton>
          ) : undefined
        }
      />

      <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
        {accessError ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <EmptyState icon={<ShieldCheck />} text={text.loadError} />
          </div>
        ) : accessDenied ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <EmptyState icon={<ShieldCheck />} text={text.denied} />
          </div>
        ) : !companyId && !isHydrating ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <EmptyState icon={<ShieldCheck />} text={text.companyRequired} />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            {partialLoadError ? (
              <Alert variant="destructive" className="shrink-0">
                <AlertDescription>{text.loadError}</AlertDescription>
              </Alert>
            ) : null}

            {matrixError && !editingRoleKey ? (
              <Alert variant="destructive" className="shrink-0">
                <AlertDescription>{matrixError}</AlertDescription>
              </Alert>
            ) : null}

            <search className="flex min-w-0 shrink-0 flex-col" aria-label={text.selectFilters}>
              <SubseccionTitleGroup title={text.selectFilters} ordinal={1} />
              <fieldset className="min-w-0 space-y-3">
                <legend className="sr-only">{text.selectFilters}</legend>
                <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 lg:grid-cols-[minmax(0,1fr)_220px_auto]">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor={searchInputId}>{text.searchCustomRolesLabel}</Label>
                    <SearchInput
                      id={searchInputId}
                      type="search"
                      value={search}
                      onChange={value => {
                        setSearch(value);
                        setCurrentPage(1);
                      }}
                      placeholder={text.searchCustomRolesPlaceholder}
                      ariaLabel={text.searchCustomRolesLabel}
                      clearAriaLabel={common.ariaLabels.clearSearch}
                      disabled={isListLoading}
                      className="w-full min-w-0"
                    />
                  </div>
                  <div className="col-span-2 flex min-w-0 flex-col gap-1.5 lg:col-span-1">
                    <Label htmlFor={scopeSelectId}>{text.filterByScope}</Label>
                    <FilterSelect
                      id={scopeSelectId}
                      value={effectiveScopeFilter}
                      options={availableScopeOptions}
                      optionLabels={scopeOptionLabels}
                      onChange={value => {
                        setScopeFilter(value as ScopeFilter);
                        setCurrentPage(1);
                      }}
                      label={text.filterByScope}
                      allLabel={text.allScopes}
                      disabled={isListLoading}
                    />
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ActionButton
                        type="button"
                        variant="outline"
                        color="danger"
                        icon={<FilterX />}
                        onClick={() => {
                          setSearch('');
                          setScopeFilter('');
                          setCurrentPage(1);
                        }}
                        disabled={!hasFilters || isListLoading}
                        aria-label={text.clearFilters}
                      />
                    </TooltipTrigger>
                    <TooltipContent side="top">{text.clearFilters}</TooltipContent>
                  </Tooltip>
                </div>
              </fieldset>
            </search>

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pr-1">
              {isListLoading ? (
                <div role="status" aria-busy="true" className="flex min-h-0 flex-col gap-2">
                  {Array.from({ length: SKELETON_COUNT }).map((_, index) => (
                    <EntityListCard key={index} statusConfig={UNIFORM_ROLE_STATUS} loading>
                      <Skeleton className="mb-1 h-4 w-48" />
                      <Skeleton className="h-3 w-32" />
                    </EntityListCard>
                  ))}
                </div>
              ) : listLoadError ? (
                <div className="flex min-h-48 flex-1 items-center justify-center rounded-lg border">
                  <EmptyState icon={<ShieldCheck />} text={text.loadError} />
                </div>
              ) : unifiedRoles.length === 0 ? (
                <div className="flex min-h-48 flex-1 items-center justify-center rounded-lg border">
                  <EmptyState icon={<ShieldCheck />} text={emptyMessage} />
                </div>
              ) : filteredRoles.length === 0 ? (
                <div className="flex min-h-48 flex-1 items-center justify-center rounded-lg border">
                  <EmptyState icon={<SearchX />} text={text.noMatchingRoles} />
                </div>
              ) : (
                <div className="databi-reveal flex flex-col gap-2">
                  {pageRoles.map(renderRoleCard)}
                </div>
              )}
            </div>

            <Separator className="shrink-0" />
            <div className="shrink-0">
              <DataPagination
                currentPage={safePage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                ariaLabel={common.ariaLabels.pagination}
                previousText={common.previous}
                nextText={common.next}
                goToPageText={common.ariaLabels.goToPage}
                disabled={isListLoading || totalPages <= 1}
              />
            </div>
          </div>
        )}
      </Card>

      {/* Custom company role create / edit dialog */}
      {roleEditor && companyId ? (
        <CreateCompanyRoleDialog
          companyId={companyId}
          companyName={companyName}
          role={roleEditor.role}
          preloadedPermissions={delegablePermissions}
          preloadedPermissionsError={delegablePermissionsError}
          trigger={roleEditor.trigger}
          onClose={() => setRoleEditor(null)}
          onSaved={savedRole => {
            invalidateCompanyRolesCache();
            setCompanyRoles(current =>
              current.some(existing => existing.key === savedRole.key)
                ? current.map(existing => (existing.key === savedRole.key ? savedRole : existing))
                : [...current, savedRole]
            );
            setCustomRoles(current =>
              current.some(existing => existing.key === savedRole.key)
                ? current.map(existing => (existing.key === savedRole.key ? savedRole : existing))
                : [...current, savedRole]
            );
            toast.success(roleEditor.role ? text.companyRoleUpdated : text.companyRoleCreated);
            setRoleEditor(null);
          }}
        />
      ) : null}

      {/* Role delete confirmation (page-level ConfirmModal) */}
      <ConfirmModal
        open={roleToDelete !== null}
        onOpenChange={open => {
          if (!open) setRoleToDelete(null);
        }}
        intent={ConfirmModalIntent.Delete}
        title={text.deleteRole}
        description={roleToDelete ? text.confirmCompanyRoleDeletion(roleToDelete.name) : undefined}
        confirmText={text.deleteRole}
        onConfirm={confirmCustomRoleDeletion}
      >
        {deleteError ? <p role="alert" className="text-sm text-destructive">{deleteError}</p> : null}
      </ConfirmModal>

      {/* Base role permissions editor dialog */}
      <Dialog
        open={editingRoleKey !== null}
        onOpenChange={open => {
          if (!open && !saving) closeRoleEditor();
        }}
      >
        <StandardModalContent
          title={
            currentRole
              ? text.editRolePermissionsTitle(currentRole.name)
              : text.editRolePermissions
          }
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
              <span className="truncate">{activeModalRoleName}</span>
            </span>
          }
          descriptionAction={
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  data-tooltip-info="true"
                  aria-label={isEditingAdminRole ? text.fixedAdminRoleTooltip : text.matrixWarning}
                  className="inline-flex shrink-0 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Info className="size-4" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end" className="max-w-xs whitespace-normal">
                {isEditingAdminRole ? text.fixedAdminRoleTooltip : text.matrixWarning}
              </TooltipContent>
            </Tooltip>
          }
          icon={KeyRound}
          className="h-[90vh] max-h-[90vh]"
          bodyClassName="overflow-hidden"
          footer={
            isEditingAdminRole ? (
              <ModalFooter
                leadingContent={
                  <StatItem icon={KeyRound} iconTooltip={text.footerActivePermissionsTooltip}>
                    {activeRoleGrantCount}
                  </StatItem>
                }
                primaryText={common.close}
                onPrimary={closeRoleEditor}
              />
            ) : (
              <ModalFooter
                leadingContent={
                  <StatItem icon={KeyRound} iconTooltip={text.footerActivePermissionsTooltip}>
                    {activeRoleGrantCount}
                  </StatItem>
                }
                primaryText={common.save}
                onPrimary={() => void saveRolePermissions()}
                primaryDisabled={!hasChanges || saving || !currentRole}
                primaryLoading={saving}
                secondaryText={common.cancel}
                secondaryColor="danger"
                onSecondary={closeRoleEditor}
                secondaryDisabled={saving}
              />
            )
          }
        >
          {matrixError ? (
            <Alert variant="destructive" className="shrink-0">
              <AlertDescription>{matrixError}</AlertDescription>
            </Alert>
          ) : null}

          {currentRole && policy ? (
            <RolePermissionGroups
              groups={catalogGroups}
              selectedKeys={currentRoleSelectedKeys}
              getPermissionKey={resourceActionKey}
              onToggle={setRoleGrantChecked}
              onSelectAll={items => bulkSetRoleGrants(items, true)}
              onClearAll={items => bulkSetRoleGrants(items, false)}
              disabled={saving}
              readOnly={isEditingAdminRole}
              idPrefix={`matrix-role-${currentRole.key}`}
              ariaLabelPrefix={currentRole.name}
            />
          ) : null}
        </StandardModalContent>
      </Dialog>
    </div>
  );
}
