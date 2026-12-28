'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Clock,
  Columns3,
  FilterX,
  ListPlus,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_PAGE_SIZE,
  type CompanyRoleAssignment,
  type ManagedUser,
} from '@ikxvxn/databi-sharedtypes';
import {
  deleteManagedUser,
  getAccountCapabilitiesCached,
  getCompanyAssignments,
  getCompanyRolesCached,
  getManagedUsersPage,
  removeCompanyAssignment,
  revokeCompanyInvitation,
  setCompanyAssignment,
  type HierarchicalAuthorizationRole,
  type ManagedUserWithMemberships,
} from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import { getCompanies } from '@/api/companyService';
import AddCompanyUsersModal from '@/components/appModals/AddCompanyUsersModal';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import CreateCompanyUserModal from '@/components/appModals/CreateCompanyUserModal';
import ManageUserCompaniesModal from '@/components/appModals/ManageUserCompaniesModal';
import { ColumnVisibilityModal } from '@/components/columnVisibility/ColumnVisibilityModal';
import { EmptyState } from '@/components/emptyState';
import { FilterSelect } from '@/components/filters/FilterSelect';
import { ReportControls } from '@/components/reports/ReportControls';
import { SearchInput } from '@/components/searchInput';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { StatItem } from '@/components/statItem';
import { ColumnSizingMenu } from '@/components/tableViewer/ColumnSizingMenu';
import DataViewer from '@/components/tableViewer/DataViewer';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { ActionButton } from '@/components/ui/action-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { UserDetailsIcons } from '@/components/users/UserDetailsIcons';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { getEntityId } from '@/lib/utils';
import { selectAuthzInvalidationTick } from '@/store/authzSlice';
import {
  addSessionCompany,
  selectCompanyNameById,
  selectCurrentCompanyId,
  upsertCompanies,
} from '@/store/authSlice';
import type { TableColumn } from '@/types/tableViewer';

type UsersTab = 'miembros' | 'compania';

const DEFAULT_MEMBER_COLUMNS = ['name', 'email', 'role', 'details'];
const DEFAULT_COMPANY_MEMBER_COLUMNS = ['name', 'email', 'details'];
const MEMBER_NAME_COLLATOR = new Intl.Collator('es', { sensitivity: 'base' });

function sortAssignmentsDeterministically(items: CompanyRoleAssignment[]): CompanyRoleAssignment[] {
  return items.slice().sort((left, right) => {
    const byName = MEMBER_NAME_COLLATOR.compare(left.name ?? '', right.name ?? '');
    if (byName !== 0) return byName;
    const byEmail = MEMBER_NAME_COLLATOR.compare(left.email ?? '', right.email ?? '');
    if (byEmail !== 0) return byEmail;
    return left.userId.localeCompare(right.userId);
  });
}

function readRequestedTabFromUrl(): UsersTab {
  if (typeof window === 'undefined') return 'miembros';
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab');
  if (tab === 'compania' || tab === 'cuentas' || params.get('panel') === 'gestion-avanzada') {
    return 'compania';
  }
  return 'miembros';
}

export default function UsuariosPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.authorizationAdmin;
  const common = locale.common;
  const dispatch = useAppDispatch();
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const sessionKey = useAppSelector(state => state.auth.session?.expiresAt);
  const companyId = useAppSelector(selectCurrentCompanyId);
  const companyNameFromStore = useAppSelector(state =>
    companyId ? selectCompanyNameById(state, companyId) : null
  );
  const roleScopeKey = currentUserId && sessionKey ? `${currentUserId}:${sessionKey}` : '';
  const authzTick = useAppSelector(selectAuthzInvalidationTick);
  const { status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const memberSearchId = useId();
  const roleFilterId = useId();
  const accountSearchId = useId();
  const accountStatusFilterId = useId();

  // Organization account capabilities
  const [capabilitiesState, setCapabilitiesState] = useState<{
    status: 'loading' | 'ready' | 'error';
    canManageUsers: boolean;
    canManageOtherCompanies: boolean;
  }>({ status: 'loading', canManageUsers: false, canManageOtherCompanies: false });
  const [requestedTab, setRequestedTab] = useState<UsersTab>(readRequestedTabFromUrl);

  // Viewer column visibility state (independent per tab)
  const [memberVisibleColumns, setMemberVisibleColumns] = useState<string[]>(DEFAULT_MEMBER_COLUMNS);
  const [accountVisibleColumns, setAccountVisibleColumns] = useState<string[]>(
    DEFAULT_COMPANY_MEMBER_COLUMNS
  );
  const [columnVisibilityOpen, setColumnVisibilityOpen] = useState(false);

  // Tab 1: active company members state
  const [membersStatus, setMembersStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [roles, setRoles] = useState<HierarchicalAuthorizationRole[]>([]);
  const [assignments, setAssignments] = useState<CompanyRoleAssignment[]>([]);
  const [fetchedCompanyName, setFetchedCompanyName] = useState<{ id: string; name: string } | null>(null);
  const companyName =
    companyNameFromStore ??
    (fetchedCompanyName && fetchedCompanyName.id === companyId ? fetchedCompanyName.name : null);
  const [companyNameError, setCompanyNameError] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState('');
  const [membersPage, setMembersPage] = useState(1);
  const [assignmentToRemove, setAssignmentToRemove] = useState<CompanyRoleAssignment | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  // Tab 2: company-wide members state (organization:manage_users only)
  const [companyStatus, setCompanyStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [accounts, setAccounts] = useState<ManagedUserWithMemberships[]>([]);
  const [accountsTotalItems, setAccountsTotalItems] = useState(0);
  const [accountsTotalPages, setAccountsTotalPages] = useState(1);
  const [accountsPage, setAccountsPage] = useState(1);
  const {
    searchQuery: accountSearch,
    setSearchQuery: setAccountSearch,
    debouncedSearch: debouncedAccountSearch,
    resetSearch: resetAccountSearch,
  } = useDebouncedSearch('');
  const [accountStatusFilter, setAccountStatusFilter] = useState<'' | 'verified' | 'pending'>('');
  const [accountsRefreshKey, setAccountsRefreshKey] = useState(0);
  const [userToDelete, setUserToDelete] = useState<ManagedUserWithMemberships | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);

  // Modal states (Tab 1: Más acciones -> Usuarios; Tab 2: row/Building2 ManageUserCompaniesModal)
  const [createUserCompanyId, setCreateUserCompanyId] = useState<string | null>(null);
  const [addFromCompanyOpen, setAddFromCompanyOpen] = useState(false);
  const [userToManage, setUserToManage] = useState<ManagedUser | null>(null);

  const canReadMembers = Boolean(companyId) && hasPermission('company_membership', 'read');
  const canUpdateMembers = Boolean(companyId) && hasPermission('company_membership', 'update');
  const canDeleteMembers = Boolean(companyId) && hasPermission('company_membership', 'delete');
  const canManageUsers = capabilitiesState.status === 'ready' && capabilitiesState.canManageUsers;
  const canCreateUser =
    Boolean(companyId) && (canManageUsers || hasPermission('company_membership', 'create'));
  const canAssignUsers =
    Boolean(companyId) && (hasPermission('company_membership', 'assign') || canManageUsers);
  const showMembersTab = Boolean(companyId) && canReadMembers;
  const showCompanyTab = canManageUsers;
  const isHydrating =
    capabilitiesState.status === 'loading' ||
    (Boolean(companyId) && (permissionsStatus === 'loading' || permissionsStatus === 'idle'));
  const activeTab: UsersTab = isHydrating
    ? !companyId
      ? 'compania'
      : requestedTab
    : showMembersTab && showCompanyTab
      ? requestedTab
      : showCompanyTab
        ? 'compania'
        : 'miembros';
  const showMembersMenuSection =
    activeTab === 'miembros' && (canCreateUser || canAssignUsers);

  // Load organization account capabilities
  useEffect(() => {
    if (!roleScopeKey) {
      setCapabilitiesState({ status: 'loading', canManageUsers: false, canManageOtherCompanies: false });
      return;
    }
    const controller = new AbortController();
    getAccountCapabilitiesCached(roleScopeKey, companyId ?? undefined, controller.signal)
      .then((capabilities) => {
        if (controller.signal.aborted) return;
        setCapabilitiesState({
          status: 'ready',
          canManageUsers: capabilities.canManageUsers,
          canManageOtherCompanies: capabilities.canManageOtherCompanies,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCapabilitiesState({ status: 'error', canManageUsers: false, canManageOtherCompanies: false });
        }
      });
    return () => controller.abort();
  }, [authzTick, companyId, roleScopeKey]);

  // Reset company-scoped & modal state when active company or session changes
  useEffect(() => {
    setAssignmentToRemove(null);
    setUserToDelete(null);
    setCreateUserCompanyId(null);
    setAddFromCompanyOpen(false);
    setUserToManage(null);
    setMemberError(null);
    setAccountError(null);
    setMemberSearch('');
    setMemberRoleFilter('');
    setMembersPage(1);
    resetAccountSearch();
    setAccountStatusFilter('');
    setAccountsPage(1);
    setFetchedCompanyName(null);
    setCompanyNameError(false);
    setRoles([]);
    setAssignments([]);
    setMembersStatus('idle');
  }, [companyId, currentUserId, resetAccountSearch, sessionKey]);

  const loadAssignments = useCallback(async (signal?: AbortSignal) => {
    if (!companyId) return;
    setAssignments(sortAssignmentsDeterministically(await getCompanyAssignments(companyId, signal)));
  }, [companyId]);

  // Load active company members when authorized
  useEffect(() => {
    if (!companyId || !canReadMembers || !roleScopeKey) {
      setMembersStatus('idle');
      return;
    }
    const controller = new AbortController();
    setMembersStatus('loading');
    setMemberError(null);
    Promise.all([
      getCompanyRolesCached(roleScopeKey, companyId, controller.signal),
      getCompanyAssignments(companyId, controller.signal),
    ])
      .then(([availableRoles, currentAssignments]) => {
        if (controller.signal.aborted) return;
        setRoles(availableRoles);
        setAssignments(sortAssignmentsDeterministically(currentAssignments));
        setMembersStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setMembersStatus('error');
      });
    return () => controller.abort();
  }, [authzTick, canReadMembers, companyId, currentUserId, roleScopeKey, sessionKey]);

  // Load company-wide users (Miembros de compañía) when tab is active
  useEffect(() => {
    if (!showCompanyTab || activeTab !== 'compania') {
      if (!showCompanyTab) {
        setCompanyStatus('idle');
        setAccounts([]);
        setAccountsTotalItems(0);
        setAccountsTotalPages(1);
      }
      return;
    }
    const controller = new AbortController();
    setCompanyStatus('loading');
    setAccountError(null);
    getManagedUsersPage(accountsPage, DEFAULT_PAGE_SIZE, controller.signal, {
      companyId: companyId ?? undefined,
      search: debouncedAccountSearch.trim() || undefined,
      status: accountStatusFilter || undefined,
    })
      .then(response => {
        if (controller.signal.aborted) return;
        setAccounts(response.data);
        setAccountsTotalItems(response.pagination.totalItems);
        setAccountsTotalPages(Math.max(1, response.pagination.totalPages));
        setCompanyStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setCompanyStatus('error');
      });
    return () => controller.abort();
  }, [
    accountStatusFilter,
    accountsPage,
    accountsRefreshKey,
    activeTab,
    companyId,
    debouncedAccountSearch,
    sessionKey,
    showCompanyTab,
  ]);

  // Load active company name only on Redux cache miss
  useEffect(() => {
    if (!companyId || !canReadMembers || companyNameFromStore) return;
    const controller = new AbortController();
    getCompanies([companyId], controller.signal)
      .then(companies => {
        if (controller.signal.aborted) return;
        const name = companies.find(company => getEntityId(company) === companyId)?.name?.trim();
        if (name) {
          setFetchedCompanyName({ id: companyId, name });
          dispatchRef.current(upsertCompanies([{ id: companyId, name }]));
        } else {
          setCompanyNameError(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCompanyNameError(true);
      });
    return () => controller.abort();
  }, [canReadMembers, companyId, companyNameFromStore]);

  // Pure permission-driven RBAC: only hard guard is keeping >= 1 active Administrador per empresa.
  const adminMembersCount = assignments.filter(
    assignment => assignment.roleKey === 'admin' && assignment.invitationStatus !== 'pending'
  ).length;

  const resolveRoleDisplay = useCallback(
    (assignment: CompanyRoleAssignment) => {
      const roleDoc = roles.find(role => role.key === assignment.roleKey);
      if (roleDoc?.name) return { label: roleDoc.name, orphaned: false };
      if (assignment.roleName) return { label: assignment.roleName, orphaned: false };
      if (assignment.roleKey.startsWith('company-')) {
        return { label: text.orphanedRoleFallback, orphaned: true };
      }
      return { label: assignment.roleKey, orphaned: false };
    },
    [roles, text.orphanedRoleFallback]
  );

  const memberRoleOptions = useMemo(() => {
    const keys = new Set<string>();
    const labels: Record<string, string> = {};
    for (const assignment of assignments) {
      const { label } = resolveRoleDisplay(assignment);
      keys.add(assignment.roleKey);
      labels[assignment.roleKey] = label;
    }
    return { options: [...keys], labels };
  }, [assignments, resolveRoleDisplay]);

  const filteredAssignments = useMemo(() => {
    const query = memberSearch.trim().toLocaleLowerCase();
    return assignments.filter(assignment => {
      if (memberRoleFilter && assignment.roleKey !== memberRoleFilter) return false;
      if (!query) return true;
      return (
        (assignment.name ?? '').toLocaleLowerCase().includes(query) ||
        (assignment.email ?? '').toLocaleLowerCase().includes(query)
      );
    });
  }, [assignments, memberRoleFilter, memberSearch]);

  const membersTotalPages = Math.max(1, Math.ceil(filteredAssignments.length / DEFAULT_PAGE_SIZE));
  const safeMembersPage = Math.min(membersPage, membersTotalPages);
  const paginatedAssignments = useMemo(
    () =>
      filteredAssignments.slice(
        (safeMembersPage - 1) * DEFAULT_PAGE_SIZE,
        safeMembersPage * DEFAULT_PAGE_SIZE
      ),
    [filteredAssignments, safeMembersPage]
  );

  const memberRows = useMemo(
    () =>
      paginatedAssignments.map(assignment => {
        const display = resolveRoleDisplay(assignment);
        return {
          userId: assignment.userId,
          name: assignment.name ?? '',
          email: assignment.email ?? '',
          roleKey: assignment.roleKey,
          roleLabel: display.label,
          roleOrphaned: display.orphaned,
          emailVerified: assignment.emailVerified !== false,
          invitationStatus: assignment.invitationStatus,
          pendingInvitationId: assignment.pendingInvitationId,
          companies: (assignment.memberships ?? []).map(item => item.companyName),
          _assignment: assignment,
        };
      }),
    [paginatedAssignments, resolveRoleDisplay]
  );

  const saveAssignmentFor = useCallback(
    async (assignment: CompanyRoleAssignment, nextRoleKey: string) => {
      if (
        !companyId ||
        !nextRoleKey ||
        nextRoleKey === assignment.roleKey ||
        savingUserId !== null ||
        !canUpdateMembers
      ) {
        return;
      }
      setMemberError(null);
      setSavingUserId(assignment.userId);
      try {
        await setCompanyAssignment({ companyId, userId: assignment.userId, roleKey: nextRoleKey });
        toast.success(text.roleUpdated);
        try {
          await loadAssignments();
        } catch {
          setMemberError(text.loadError);
        }
      } catch (requestError: unknown) {
        setMemberError(requestError instanceof ApiError ? requestError.message : text.saveError);
      } finally {
        setSavingUserId(null);
      }
    },
    [
      canUpdateMembers,
      companyId,
      loadAssignments,
      savingUserId,
      text.loadError,
      text.roleUpdated,
      text.saveError,
    ]
  );

  const confirmRemoveAssignment = async () => {
    if (!companyId || !assignmentToRemove || !canDeleteMembers) return false;
    setMemberError(null);
    setSavingUserId(assignmentToRemove.pendingInvitationId ?? assignmentToRemove.userId);
    try {
      if (assignmentToRemove.pendingInvitationId) {
        await revokeCompanyInvitation(assignmentToRemove.pendingInvitationId, companyId);
        toast.success(
          text.invitationRevoked(
            assignmentToRemove.name ?? assignmentToRemove.email ?? '',
            companyName ?? ''
          )
        );
      } else {
        await removeCompanyAssignment(companyId, assignmentToRemove.userId);
        toast.success(
          text.companyMemberAccessRemoved(
            assignmentToRemove.name ?? assignmentToRemove.email ?? '',
            companyName ?? ''
          )
        );
      }
      if (showCompanyTab) {
        setAccountsRefreshKey(key => key + 1);
      }
      try {
        await loadAssignments();
      } catch {
        setMemberError(text.loadError);
      }
      return true;
    } catch (requestError: unknown) {
      setMemberError(requestError instanceof ApiError ? requestError.message : text.saveError);
      return false;
    } finally {
      setSavingUserId(null);
    }
  };

  const confirmDeleteAccount = async () => {
    if (!userToDelete || !showCompanyTab) return false;
    setAccountError(null);
    setDeletingUserId(userToDelete.id);
    try {
      await deleteManagedUser(userToDelete.id, companyId ?? undefined);
      toast.success(text.userDeleted);
      if (accounts.length <= 1 && accountsPage > 1) {
        setAccountsPage(page => Math.max(1, page - 1));
      }
      setAccountsRefreshKey(key => key + 1);
      if (canReadMembers && companyId) {
        try {
          await loadAssignments();
        } catch {
          setMemberError(text.loadError);
        }
      }
      return true;
    } catch (requestError: unknown) {
      setAccountError(requestError instanceof ApiError ? requestError.message : text.saveError);
      return false;
    } finally {
      setDeletingUserId(null);
    }
  };

  const hasMemberActionAccess = Boolean(companyId) && (canCreateUser || canAssignUsers);
  const accessDenied =
    !isHydrating &&
    !showMembersTab &&
    !showCompanyTab &&
    !hasMemberActionAccess &&
    capabilitiesState.status !== 'error' &&
    permissionsStatus !== 'error';
  const accessError =
    !isHydrating &&
    !showMembersTab &&
    !showCompanyTab &&
    !hasMemberActionAccess &&
    (capabilitiesState.status === 'error' || permissionsStatus === 'error');

  const boolLabels = {
    true: locale.pages.dataViewer.boolTrue,
    false: locale.pages.dataViewer.boolFalse,
  };

  const memberColumns: TableColumn[] = useMemo(
    () => [
      { key: 'name', label: text.name },
      { key: 'email', label: text.email },
      {
        key: 'role',
        label: text.role,
        minWidth: 180,
        compactCell: true,
        render: (_value, row) => {
          const assignment = row._assignment as CompanyRoleAssignment;
          const orphaned = Boolean(row.roleOrphaned);
          const label = String(row.roleLabel ?? '');
          const isSelf = assignment.userId === currentUserId;
          const isPendingInvitation = assignment.invitationStatus === 'pending';
          const isLastAdmin =
            assignment.roleKey === 'admin' && !isPendingInvitation && adminMembersCount <= 1;
          const canEditRow = canUpdateMembers && !isSelf && !isLastAdmin && !isPendingInvitation;
          const rowAssignableRoles = canEditRow ? roles : [];
          const hasAlternativeRole = rowAssignableRoles.some(
            option => option.key !== assignment.roleKey
          );

          if (canEditRow && rowAssignableRoles.length > 0) {
            return (
              <div className="flex min-w-0 items-center gap-1.5" onClick={event => event.stopPropagation()}>
                <Select
                  value={assignment.roleKey}
                  disabled={savingUserId !== null || !hasAlternativeRole}
                  onValueChange={nextRoleKey => void saveAssignmentFor(assignment, nextRoleKey)}
                >
                  <SelectTrigger
                    size="xs"
                    aria-label={`${text.changeRole}: ${assignment.name}`}
                    className="w-full min-w-[140px] max-w-[210px] px-2.5 text-sm"
                  >
                    <SelectValue placeholder={label}>{label}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {rowAssignableRoles.map(role => (
                      <SelectItem key={role.key} value={role.key}>
                        {role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {orphaned ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={text.orphanedRoleTooltip}
                        className="inline-flex shrink-0 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Clock className="size-3.5" aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs whitespace-normal">
                      {text.orphanedRoleTooltip}
                    </TooltipContent>
                  </Tooltip>
                ) : null}
              </div>
            );
          }

          return (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="truncate">{label}</span>
              {orphaned ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={text.orphanedRoleTooltip}
                      className="inline-flex shrink-0 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Clock className="size-3.5" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs whitespace-normal">
                    {text.orphanedRoleTooltip}
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </span>
          );
        },
      },
      {
        key: 'details',
        label: text.detailsColumn,
        minWidth: 110,
        render: (_value, row) => {
          const assignment = row._assignment as CompanyRoleAssignment;
          const isPendingInvitation = assignment.invitationStatus === 'pending';
          return (
            <UserDetailsIcons
              emailVerified={Boolean(row.emailVerified)}
              verifiedLabel={text.emailVerified}
              pendingLabel={isPendingInvitation ? text.invitationPending : text.emailPending}
              isCurrentUser={!isPendingInvitation && assignment.userId === currentUserId}
              currentUserLabel={text.currentUser}
            />
          );
        },
      },
    ],
    [
      adminMembersCount,
      canUpdateMembers,
      currentUserId,
      roles,
      saveAssignmentFor,
      savingUserId,
      text.changeRole,
      text.currentUser,
      text.detailsColumn,
      text.email,
      text.emailPending,
      text.emailVerified,
      text.invitationPending,
      text.name,
      text.orphanedRoleTooltip,
      text.role,
    ]
  );

  const accountColumns: TableColumn[] = useMemo(
    () => [
      { key: 'name', label: text.name },
      { key: 'email', label: text.email },
      {
        key: 'details',
        label: text.detailsColumn,
        minWidth: 110,
        render: (_value, row) => {
          const account = row._account as ManagedUserWithMemberships;
          const memberships = account.memberships ?? [];
          const inActiveCompany = Boolean(
            companyId && memberships.some(membership => membership.companyId === companyId)
          );
          const linkedCompaniesTooltip =
            memberships.length === 0
              ? null
              : inActiveCompany
                ? memberships.length > 1
                  ? text.thisCompanyAndMore(memberships.length - 1)
                  : text.onlyThisCompany
                : text.companyCountTooltip(memberships.length);
          return (
            <UserDetailsIcons
              emailVerified={account.emailVerified !== false}
              verifiedLabel={text.emailVerified}
              pendingLabel={text.emailPending}
              linkedCompaniesTooltip={linkedCompaniesTooltip}
              isCurrentUser={account.id === currentUserId}
              currentUserLabel={text.currentUser}
            />
          );
        },
      },
    ],
    [companyId, currentUserId, text]
  );

  const hasMemberFilters = Boolean(memberSearch.trim() || memberRoleFilter);
  const membersLoading = membersStatus === 'loading' || membersStatus === 'idle';
  const hasAccountFilters = Boolean(accountSearch.trim() || accountStatusFilter);
  const accountsLoading = companyStatus === 'loading' || companyStatus === 'idle';
  const safeAccountsPage = Math.min(accountsPage, Math.max(1, accountsTotalPages));
  const accountRows = useMemo(
    () =>
      accounts.map(account => ({
        userId: account.id,
        name: account.name ?? '',
        email: account.email ?? '',
        _account: account,
      })),
    [accounts]
  );

  const toManagedUser = useCallback(
    (account: ManagedUserWithMemberships): ManagedUser => ({
      id: account.id,
      name: account.name ?? '',
      email: account.email ?? '',
      emailVerified: account.emailVerified !== false,
    }),
    []
  );

  const handleAccountRowClick = useCallback(
    (row: Record<string, unknown>) => {
      if (deletingUserId !== null || savingUserId !== null) return;
      const account = row._account as ManagedUserWithMemberships | undefined;
      if (!account) return;
      setUserToManage(toManagedUser(account));
    },
    [deletingUserId, savingUserId, toManagedUser]
  );

  const activeColumnOptions = (activeTab === 'compania' ? accountColumns : memberColumns).map(
    column => ({ value: column.key, label: column.label })
  );
  const activeVisibleColumns =
    activeTab === 'compania' ? accountVisibleColumns : memberVisibleColumns;
  const applyActiveVisibleColumns =
    activeTab === 'compania' ? setAccountVisibleColumns : setMemberVisibleColumns;
  const showHeaderMenu = !accessDenied && !accessError && !(!companyId && !isHydrating && !showCompanyTab);

  return (
    <DataViewerProvider>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4 pb-20 md:pb-4">
        <SeccionTitleGroup
          title={text.usersTitle}
          description={text.usersDescription}
          Icon={Users}
          action={
            showHeaderMenu ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <ActionButton
                    type="button"
                    responsive
                    variant="primary"
                    icon={<ListPlus />}
                    aria-label={common.moreActions}
                  >
                    {common.moreActions}
                  </ActionButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>{common.viewerMenu}</DropdownMenuLabel>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger className="gap-2">
                      <Columns3 className="size-4 stroke-[1.5]" />
                      {locale.pages.clientReports.viewerColumnsRows}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuItem onSelect={() => setColumnVisibilityOpen(true)}>
                        <Columns3 className="size-4 stroke-[1.5]" />
                        {common.columnVisibility.title}
                      </DropdownMenuItem>
                      <ColumnSizingMenu labels={common} showLabel={false} showActionColumnControl />
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>

                  {showMembersMenuSection ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel>{text.usersMenuSection}</DropdownMenuLabel>
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger className="gap-2">
                          <UserPlus className="size-4 stroke-[1.5]" />
                          {text.addUserToCompany}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          {canCreateUser ? (
                            <DropdownMenuItem
                              disabled={!companyId}
                              onSelect={() => {
                                if (!companyId) return;
                                setCreateUserCompanyId(companyId);
                              }}
                            >
                              <UserPlus className="size-4 stroke-[1.5]" />
                              {text.createNewUser}
                            </DropdownMenuItem>
                          ) : null}
                          {canAssignUsers ? (
                            <DropdownMenuItem
                              disabled={!companyId}
                              onSelect={() => {
                                if (!companyId) return;
                                setAddFromCompanyOpen(true);
                              }}
                            >
                              <Users className="size-4 stroke-[1.5]" />
                              {text.fromCompany}
                            </DropdownMenuItem>
                          ) : null}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null
          }
        />

        <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
          {accessError ? (
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <EmptyState icon={<Users />} text={text.loadError} />
            </div>
          ) : accessDenied ? (
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <EmptyState icon={<Users />} text={text.denied} />
            </div>
          ) : !companyId && !isHydrating && !showCompanyTab ? (
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <EmptyState icon={<Users />} text={text.selectUserPrompt} />
            </div>
          ) : (
            <Tabs
              value={activeTab}
              onValueChange={value => setRequestedTab(value as UsersTab)}
              className="flex min-h-0 flex-1 flex-col gap-4"
            >
              {showMembersTab && showCompanyTab ? (
                <TabsList aria-label={text.usersTitle}>
                  <TabsTrigger value="miembros">{text.companyMembersTab}</TabsTrigger>
                  <TabsTrigger value="compania">{text.systemAccountsTab}</TabsTrigger>
                </TabsList>
              ) : null}

              <TabsContent value="miembros" className="flex min-h-0 flex-1 flex-col gap-3">
                {!showMembersTab && !isHydrating ? (
                  <div className="flex min-h-0 flex-1 items-center justify-center">
                    <EmptyState icon={<Users />} text={text.denied} />
                  </div>
                ) : (
                  <>
                    {companyNameError ? (
                      <Alert variant="destructive" className="shrink-0 py-2">
                        <AlertDescription>{text.rolesCompanyNameError}</AlertDescription>
                      </Alert>
                    ) : null}

                    {!assignmentToRemove && memberError ? (
                      <Alert variant="destructive" className="shrink-0">
                        <AlertDescription>{memberError}</AlertDescription>
                      </Alert>
                    ) : null}

                    <ReportControls
                      id="company-members-filters"
                      showText={locale.pages.clientReports.showControls}
                      hideText={locale.pages.clientReports.hideControls}
                      leadingContent={
                        <>
                          <StatItem inline icon={Building2} iconTooltip={text.subtitleActiveCompanyTooltip}>
                            <SkeletonTransition
                              loading={!companyName && !companyNameError}
                              skeleton={<Skeleton className="my-0.5 h-3 w-28" aria-hidden="true" />}
                            >
                              <span>{companyName ?? ''}</span>
                            </SkeletonTransition>
                          </StatItem>
                          <StatItem inline icon={Users} iconTooltip={text.activeMembersCountTooltip}>
                            <SkeletonTransition
                              loading={isHydrating || membersLoading}
                              skeleton={<Skeleton className="my-0.5 h-3 w-8" aria-hidden="true" />}
                            >
                              <span>{filteredAssignments.length}</span>
                            </SkeletonTransition>
                          </StatItem>
                        </>
                      }
                    >
                      <search className="flex min-w-0 shrink-0 flex-col" aria-label={text.selectFilters}>
                        <SubseccionTitleGroup title={text.selectFilters} ordinal={1} />
                        <fieldset className="min-w-0 space-y-3">
                          <legend className="sr-only">{text.selectFilters}</legend>
                          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 lg:grid-cols-[minmax(0,1fr)_220px_auto]">
                            <div className="flex min-w-0 flex-col gap-1.5">
                              <Label htmlFor={memberSearchId}>{text.searchMembersLabel}</Label>
                              <SearchInput
                                id={memberSearchId}
                                type="search"
                                value={memberSearch}
                                onChange={value => {
                                  setMemberSearch(value);
                                  setMembersPage(1);
                                }}
                                placeholder={text.searchMembersPlaceholder}
                                ariaLabel={text.searchMembersLabel}
                                clearAriaLabel={common.ariaLabels.clearSearch}
                                disabled={isHydrating || membersLoading}
                                className="w-full min-w-0"
                              />
                            </div>
                            <div className="col-span-2 flex min-w-0 flex-col gap-1.5 lg:col-span-1">
                              <Label htmlFor={roleFilterId}>{text.filterByRole}</Label>
                              <FilterSelect
                                id={roleFilterId}
                                value={memberRoleFilter}
                                options={memberRoleOptions.options}
                                optionLabels={memberRoleOptions.labels}
                                onChange={value => {
                                  setMemberRoleFilter(value);
                                  setMembersPage(1);
                                }}
                                label={text.filterByRole}
                                allLabel={text.allRoles}
                                disabled={isHydrating || membersLoading}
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
                                    setMemberSearch('');
                                    setMemberRoleFilter('');
                                    setMembersPage(1);
                                  }}
                                  disabled={!hasMemberFilters || isHydrating || membersLoading}
                                  aria-label={text.clearFilters}
                                />
                              </TooltipTrigger>
                              <TooltipContent side="top">{text.clearFilters}</TooltipContent>
                            </Tooltip>
                          </div>
                        </fieldset>
                      </search>
                    </ReportControls>

                    <DataViewer
                      columns={memberColumns.filter(column => memberVisibleColumns.includes(column.key))}
                      data={memberRows}
                      pageSize={DEFAULT_PAGE_SIZE}
                      totalItems={filteredAssignments.length}
                      loading={isHydrating || membersLoading}
                      errorText={membersStatus === 'error' ? text.loadError : undefined}
                      emptyText={hasMemberFilters ? text.noMatchingMembers : text.noAssignments}
                      loadingText={text.loadingMembers}
                      boolLabels={boolLabels}
                      layoutKey="company-members"
                      renderRowActions={row => {
                        const assignment = row._assignment as CompanyRoleAssignment;
                        const isPendingInvitation =
                          assignment.invitationStatus === 'pending' &&
                          Boolean(assignment.pendingInvitationId);
                        const isSelf = !isPendingInvitation && assignment.userId === currentUserId;
                        const isLastAdmin =
                          assignment.roleKey === 'admin' &&
                          !isPendingInvitation &&
                          adminMembersCount <= 1;
                        const removeDisabled =
                          !canDeleteMembers || isSelf || isLastAdmin || savingUserId !== null;
                        const defaultActionLabel = isPendingInvitation
                          ? text.revokeInvitation
                          : text.removeAssignment;
                        const removeTooltip = isSelf
                          ? text.cannotRemoveSelf
                          : isLastAdmin
                            ? text.cannotRemoveLastAdmin
                            : !canDeleteMembers
                              ? text.membershipReadOnly
                              : defaultActionLabel;

                        return (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="!size-7 !p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                  aria-label={`${defaultActionLabel}: ${assignment.name ?? assignment.email ?? ''}`}
                                  disabled={removeDisabled}
                                  onClick={() => {
                                    setMemberError(null);
                                    setAssignmentToRemove(assignment);
                                  }}
                                >
                                  <UserMinus className="size-4" aria-hidden="true" />
                                </Button>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs whitespace-normal">
                              {removeTooltip}
                            </TooltipContent>
                          </Tooltip>
                        );
                      }}
                      pagination={{
                        currentPage: safeMembersPage,
                        totalPages: membersTotalPages,
                        onPageChange: setMembersPage,
                        ariaLabel: common.ariaLabels.pagination,
                        previousText: common.previous,
                        nextText: common.next,
                        goToPageText: common.ariaLabels.goToPage,
                      }}
                    />
                  </>
                )}
              </TabsContent>

              {showCompanyTab ? (
                <TabsContent value="compania" className="flex min-h-0 flex-1 flex-col gap-3">
                  {!userToDelete && accountError ? (
                    <Alert variant="destructive" className="shrink-0">
                      <AlertDescription>{accountError}</AlertDescription>
                    </Alert>
                  ) : null}

                  <ReportControls
                    id="company-accounts-filters"
                    showText={locale.pages.clientReports.showControls}
                    hideText={locale.pages.clientReports.hideControls}
                    leadingContent={
                      <StatItem inline icon={Users} iconTooltip={text.systemAccountsCountTooltip}>
                        <SkeletonTransition
                          loading={isHydrating || accountsLoading}
                          skeleton={<Skeleton className="my-0.5 h-3 w-8" aria-hidden="true" />}
                        >
                          <span>{accountsTotalItems}</span>
                        </SkeletonTransition>
                      </StatItem>
                    }
                  >
                    <search className="flex min-w-0 shrink-0 flex-col" aria-label={text.selectFilters}>
                      <SubseccionTitleGroup title={text.selectFilters} ordinal={1} />
                      <fieldset className="min-w-0 space-y-3">
                        <legend className="sr-only">{text.selectFilters}</legend>
                        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 lg:grid-cols-[minmax(0,1fr)_220px_auto]">
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <Label htmlFor={accountSearchId}>{text.searchAccountsLabel}</Label>
                            <SearchInput
                              id={accountSearchId}
                              type="search"
                              value={accountSearch}
                              onChange={value => {
                                setAccountSearch(value);
                                setAccountsPage(1);
                              }}
                              placeholder={text.searchAccountsPlaceholder}
                              ariaLabel={text.searchAccountsLabel}
                              clearAriaLabel={common.ariaLabels.clearSearch}
                              disabled={isHydrating || accountsLoading}
                              className="w-full min-w-0"
                            />
                          </div>
                          <div className="col-span-2 flex min-w-0 flex-col gap-1.5 lg:col-span-1">
                            <Label htmlFor={accountStatusFilterId}>{text.filterByStatus}</Label>
                            <FilterSelect
                              id={accountStatusFilterId}
                              value={accountStatusFilter}
                              options={['verified', 'pending']}
                              optionLabels={{
                                verified: text.emailVerified,
                                pending: text.emailPending,
                              }}
                              onChange={value => {
                                setAccountStatusFilter(value as '' | 'verified' | 'pending');
                                setAccountsPage(1);
                              }}
                              label={text.filterByStatus}
                              allLabel={text.allStatuses}
                              disabled={isHydrating || accountsLoading}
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
                                  resetAccountSearch();
                                  setAccountStatusFilter('');
                                  setAccountsPage(1);
                                }}
                                disabled={!hasAccountFilters || isHydrating || accountsLoading}
                                aria-label={text.clearFilters}
                              />
                            </TooltipTrigger>
                            <TooltipContent side="top">{text.clearFilters}</TooltipContent>
                          </Tooltip>
                        </div>
                      </fieldset>
                    </search>
                  </ReportControls>

                  <DataViewer
                    columns={accountColumns.filter(column => accountVisibleColumns.includes(column.key))}
                    data={accountRows}
                    pageSize={DEFAULT_PAGE_SIZE}
                    totalItems={accountsTotalItems}
                    loading={isHydrating || accountsLoading}
                    errorText={companyStatus === 'error' ? text.loadError : undefined}
                    emptyText={hasAccountFilters ? text.noMatchingMembers : text.noUsers}
                    loadingText={text.loadingUsers}
                    boolLabels={boolLabels}
                    layoutKey="company-accounts"
                    onRowClick={
                      deletingUserId === null && savingUserId === null
                        ? handleAccountRowClick
                        : undefined
                    }
                    renderRowActions={row => {
                      const account = row._account as ManagedUserWithMemberships;
                      const isSelf = account.id === currentUserId;
                      const isLastAdminInActiveCompany = Boolean(
                        companyId &&
                          adminMembersCount <= 1 &&
                          (account.memberships ?? []).some(
                            membership =>
                              membership.companyId === companyId && membership.roleKey === 'admin'
                          )
                      );
                      const deleteDisabled =
                        isSelf ||
                        isLastAdminInActiveCompany ||
                        deletingUserId !== null ||
                        savingUserId !== null;
                      const deleteTooltip = isSelf
                        ? text.cannotDeleteSelf
                        : isLastAdminInActiveCompany
                          ? text.cannotRemoveLastAdmin
                          : text.deleteUser;
                      const managedUser = toManagedUser(account);

                      return (
                        <>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="!size-7 !p-0 text-primary hover:bg-primary/10 hover:text-primary"
                                  aria-label={`${text.manageUserCompanies}: ${account.name ?? account.email ?? ''}`}
                                  disabled={deletingUserId !== null || savingUserId !== null}
                                  onClick={() => setUserToManage(managedUser)}
                                >
                                  <Building2 className="size-4" aria-hidden="true" />
                                </Button>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs whitespace-normal">
                              {text.manageUserCompanies}
                            </TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="!size-7 !p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                  aria-label={`${text.deleteUser}: ${account.name ?? account.email ?? ''}`}
                                  disabled={deleteDisabled}
                                  onClick={() => {
                                    setAccountError(null);
                                    setUserToDelete(account);
                                  }}
                                >
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </Button>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs whitespace-normal">
                              {deleteTooltip}
                            </TooltipContent>
                          </Tooltip>
                        </>
                      );
                    }}
                    pagination={{
                      currentPage: safeAccountsPage,
                      totalPages: accountsTotalPages,
                      onPageChange: setAccountsPage,
                      ariaLabel: common.ariaLabels.pagination,
                      previousText: common.previous,
                      nextText: common.next,
                      goToPageText: common.ariaLabels.goToPage,
                    }}
                  />
                </TabsContent>
              ) : null}
            </Tabs>
          )}
        </Card>

        <ColumnVisibilityModal
          open={columnVisibilityOpen}
          onOpenChange={setColumnVisibilityOpen}
          options={activeColumnOptions}
          selectedValues={activeVisibleColumns}
          onApply={applyActiveVisibleColumns}
          labels={common.columnVisibility}
        />

        {createUserCompanyId ? (
          <CreateCompanyUserModal
            key={createUserCompanyId}
            companyId={createUserCompanyId}
            title={text.createUser}
            preloadedRoles={
              createUserCompanyId === companyId && membersStatus === 'ready' ? roles : null
            }
            onClose={() => setCreateUserCompanyId(null)}
            onCreated={() => {
              setCreateUserCompanyId(null);
              toast.success(text.userCreatedPending);
            }}
          />
        ) : null}

        {addFromCompanyOpen && companyId ? (
          <AddCompanyUsersModal
            key={`add-from-company-${companyId}`}
            companyId={companyId}
            companyName={companyName}
            preloadedRoles={membersStatus === 'ready' ? roles : null}
            onClose={() => setAddFromCompanyOpen(false)}
            onAdded={addedCount => {
              setAddFromCompanyOpen(false);
              toast.success(text.addUsersSuccess(addedCount));
              if (showCompanyTab) {
                setAccountsRefreshKey(key => key + 1);
              }
              void loadAssignments().catch(() => undefined);
            }}
          />
        ) : null}

        {userToManage ? (
          <ManageUserCompaniesModal
            user={userToManage}
            companyId={companyId ?? undefined}
            onClose={() => setUserToManage(null)}
            onChanged={(changedCompanyId, action) => {
              if (action === 'add' && userToManage.id === currentUserId) {
                dispatch(addSessionCompany({ userId: userToManage.id, companyId: changedCompanyId }));
              }
              if (showCompanyTab) {
                setAccountsRefreshKey(key => key + 1);
              }
              if (canReadMembers && companyId) {
                void loadAssignments().catch(() => undefined);
              }
            }}
          />
        ) : null}

        <ConfirmModal
          open={assignmentToRemove !== null}
          onOpenChange={open => { if (!open) setAssignmentToRemove(null); }}
          intent={ConfirmModalIntent.Delete}
          title={
            assignmentToRemove?.pendingInvitationId ? text.revokeInvitation : text.removeAssignment
          }
          description={
            assignmentToRemove
              ? (assignmentToRemove.pendingInvitationId
                  ? text.confirmInvitationRevocation
                  : text.confirmCompanyMemberRemoval)(
                  assignmentToRemove.name ?? assignmentToRemove.email ?? '',
                  companyName ?? ''
                )
              : undefined
          }
          confirmText={
            assignmentToRemove?.pendingInvitationId ? text.revokeInvitation : text.removeAssignment
          }
          cancelText={common.cancel}
          onConfirm={confirmRemoveAssignment}
        >
          {memberError ? <p role="alert" className="text-sm text-destructive">{memberError}</p> : null}
        </ConfirmModal>

        <ConfirmModal
          open={userToDelete !== null}
          onOpenChange={open => { if (!open) setUserToDelete(null); }}
          intent={ConfirmModalIntent.Delete}
          title={text.deleteUserTitle}
          description={text.deleteUserDescription}
          confirmText={common.delete}
          cancelText={common.cancel}
          onConfirm={confirmDeleteAccount}
        >
          {accountError ? <p role="alert" className="text-sm text-destructive">{accountError}</p> : null}
        </ConfirmModal>
      </div>
    </DataViewerProvider>
  );
}
