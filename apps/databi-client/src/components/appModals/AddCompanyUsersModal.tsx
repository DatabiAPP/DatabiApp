'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Info,
  ListChecks,
  Users,
} from 'lucide-react';
import {
  DEFAULT_PAGE_SIZE,
  type IPaginatedResponse,
} from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import {
  assignCompanyUsers,
  getCompanyRolesCached,
  getManagedUsersPage,
  type HierarchicalAuthorizationRole,
  type ManagedUserWithMemberships,
} from '@/api/authorizationService';
import { getCompanies } from '@/api/companyService';
import ModalFooter from '@/components/appModals/ModalFooter';
import { SearchInput } from '@/components/searchInput';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { StatItem } from '@/components/statItem';
import DataViewer from '@/components/tableViewer/DataViewer';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { UserDetailsIcons } from '@/components/users/UserDetailsIcons';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { getEntityId } from '@/lib/utils';
import { selectCompanyNameById, upsertCompanies } from '@/store/authSlice';
import type { TableColumn } from '@/types/tableViewer';

interface Props {
  companyId: string;
  companyName?: string | null;
  preloadedRoles?: HierarchicalAuthorizationRole[] | null;
  onClose: () => void;
  onAdded: (count: number) => void;
}

const EMPTY_USERS_PAGE: IPaginatedResponse<ManagedUserWithMemberships> = {
  data: [],
  pagination: {
    page: 1,
    limit: DEFAULT_PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  },
};

function selectDefaultRoleKey(
  roles: HierarchicalAuthorizationRole[],
  currentKey: string
): string {
  if (roles.some(role => role.key === currentKey)) return currentKey;
  return (
    roles.find(role => role.key === 'analyst')?.key ??
    roles.find(role => role.key === 'employee')?.key ??
    roles[0]?.key ??
    ''
  );
}

export default function AddCompanyUsersModal({
  companyId,
  companyName: companyNameProp,
  preloadedRoles,
  onClose,
  onAdded,
}: Props) {
  const { common, pages: { authorizationAdmin: text, dataViewer: viewerText } } = getLocaleTexts();
  const dispatch = useAppDispatch();
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const sessionKey = useAppSelector(state => state.auth.session?.expiresAt);
  const companyNameFromStore = useAppSelector(state => selectCompanyNameById(state, companyId));
  const roleScopeKey = currentUserId && sessionKey ? `${currentUserId}:${sessionKey}` : '';

  const searchId = useId();
  const roleSelectId = useId();

  const [fetchedCompanyName, setFetchedCompanyName] = useState<string | null>(null);
  const companyName = companyNameProp ?? companyNameFromStore ?? fetchedCompanyName;

  const initialSelectableRoles = preloadedRoles ?? null;
  const [roles, setRoles] = useState<HierarchicalAuthorizationRole[] | null>(initialSelectableRoles);
  const [rolesError, setRolesError] = useState(false);
  const [selectedRoleKey, setSelectedRoleKey] = useState(() =>
    preloadedRoles ? selectDefaultRoleKey(preloadedRoles, '') : ''
  );

  const [usersPage, setUsersPage] = useState<IPaginatedResponse<ManagedUserWithMemberships>>(EMPTY_USERS_PAGE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(() => new Set());
  const {
    searchQuery,
    setSearchQuery,
    debouncedSearch,
  } = useDebouncedSearch();

  // Sync or fetch assignable roles for target company
  useEffect(() => {
    if (preloadedRoles && preloadedRoles.length > 0) {
      setRoles(preloadedRoles);
      setRolesError(false);
      setSelectedRoleKey(current => selectDefaultRoleKey(preloadedRoles, current));
      return;
    }
    if (!roleScopeKey) return;
    const controller = new AbortController();
    setRoles(null);
    setRolesError(false);
    getCompanyRolesCached(roleScopeKey, companyId, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setRoles(result);
        setSelectedRoleKey(current => selectDefaultRoleKey(result, current));
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRoles([]);
          setRolesError(true);
        }
      });
    return () => controller.abort();
  }, [companyId, preloadedRoles, roleScopeKey]);

  // Fallback company name fetch on store cache miss
  useEffect(() => {
    if (companyNameProp || companyNameFromStore) return;
    const controller = new AbortController();
    getCompanies([companyId], controller.signal)
      .then(list => {
        if (controller.signal.aborted) return;
        const name = list.find(item => getEntityId(item) === companyId)?.name?.trim();
        if (name) {
          setFetchedCompanyName(name);
          dispatchRef.current(upsertCompanies([{ id: companyId, name }]));
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [companyId, companyNameFromStore, companyNameProp]);

  const loadCandidates = useCallback(
    async (page: number, signal?: AbortSignal, search = debouncedSearch) => {
      setLoading(true);
      setLoadError(null);
      try {
        const result = await getManagedUsersPage(page, DEFAULT_PAGE_SIZE, signal, {
          companyId,
          excludeCompanyId: companyId,
          search: search.trim() || undefined,
        });
        if (signal?.aborted) return;
        setUsersPage(result);
      } catch (requestError: unknown) {
        if (!signal?.aborted) {
          setLoadError(requestError instanceof ApiError ? requestError.message : text.loadError);
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [companyId, debouncedSearch, text.loadError]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCandidates(1, controller.signal, debouncedSearch);
    return () => controller.abort();
  }, [debouncedSearch, loadCandidates]);

  const availableRoles = roles ?? [];

  const handleRowSelectionChange = useCallback(
    (rowKey: string, selected: boolean) => {
      if (saving) return;
      setSelectedUserIds(current => {
        const next = new Set(current);
        if (selected) next.add(rowKey);
        else next.delete(rowKey);
        return next;
      });
    },
    [saving]
  );

  const handleSelectAllRows = useCallback(
    (selected: boolean) => {
      if (saving) return;
      setSelectedUserIds(current => {
        const next = new Set(current);
        for (const user of usersPage.data) {
          if (selected) next.add(user.id);
          else next.delete(user.id);
        }
        return next;
      });
    },
    [saving, usersPage.data]
  );

  const handleSubmit = async () => {
    if (saving || selectedUserIds.size === 0 || !selectedRoleKey) return;
    setSaving(true);
    setSaveError(null);
    try {
      await assignCompanyUsers({
        companyId,
        userIds: [...selectedUserIds],
        roleKey: selectedRoleKey,
      });
      onAdded(selectedUserIds.size);
    } catch (requestError: unknown) {
      setSaveError(requestError instanceof ApiError ? requestError.message : text.saveError);
      setSaving(false);
    }
  };

  const hasSearch = Boolean(debouncedSearch.trim());
  const boolLabels = useMemo(
    () => ({ true: viewerText.boolTrue, false: viewerText.boolFalse }),
    [viewerText.boolFalse, viewerText.boolTrue]
  );

  const columns: TableColumn[] = useMemo(
    () => [
      { key: 'name', label: text.name },
      { key: 'email', label: text.email },
      {
        key: 'details',
        label: text.detailsColumn,
        minWidth: 110,
        render: (_value, row) => {
          const account = row._user as ManagedUserWithMemberships;
          const memberships = account.memberships ?? [];
          const linkedCompaniesTooltip =
            memberships.length > 0
              ? text.companyCountTooltip(memberships.length)
              : null;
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
    [currentUserId, text]
  );

  const candidateRows = useMemo(
    () =>
      usersPage.data.map(user => ({
        id: user.id,
        name: user.name ?? '',
        email: user.email ?? '',
        _user: user,
      })),
    [usersPage.data]
  );

  const subtitleDescription = (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle">
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex shrink-0" aria-label={text.subtitleTargetCompanyTooltip}>
            <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom">{text.subtitleTargetCompanyTooltip}</TooltipContent>
      </Tooltip>
      {companyName ? (
        <span className="databi-reveal truncate">{companyName}</span>
      ) : (
        <span
          className="my-0.5 inline-block h-3 w-36 animate-pulse rounded-md bg-accent motion-reduce:animate-none"
          aria-hidden="true"
        />
      )}
    </span>
  );

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent
        onOpenAutoFocus={event => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.focus?.();
        }}
        className="general-modal-container flex h-[90vh] max-h-[90vh] w-[95vw] flex-col overflow-hidden bg-card sm:w-full sm:max-w-4xl"
      >
        <DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">
          <DialogTitle className="sr-only">{text.addFromCompanyTitle}</DialogTitle>
          <DialogDescription asChild className="sr-only">
            <div>{companyName ?? text.addFromCompanyTitle}</div>
          </DialogDescription>
          <SeccionTitleGroup
            title={text.addFromCompanyTitle}
            Icon={Users}
            description={subtitleDescription}
          />
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {rolesError ? (
            <Alert variant="destructive" className="shrink-0">
              <AlertDescription>{text.rolesLoadError}</AlertDescription>
            </Alert>
          ) : null}
          {saveError ? (
            <Alert variant="destructive" className="shrink-0">
              <AlertDescription>{saveError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Label htmlFor={searchId}>{text.searchMembersLabel}</Label>
              <SearchInput
                id={searchId}
                type="search"
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder={text.searchMembersPlaceholder}
                ariaLabel={text.searchMembersLabel}
                clearAriaLabel={common.ariaLabels.clearSearch}
                disabled={saving}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-1.5 sm:w-52">
              <div className="flex h-5 items-center gap-1.5">
                <Label htmlFor={roleSelectId}>{text.initialRole}</Label>
                {selectedRoleKey === 'analyst' ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        data-tooltip-info="true"
                        aria-label={text.analystRoleDescription}
                        className="inline-flex text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Info className="size-3.5" aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" align="start" className="max-w-xs whitespace-normal">
                      {text.analystRoleDescription}
                    </TooltipContent>
                  </Tooltip>
                ) : null}
              </div>
              <SkeletonTransition
                loading={roles === null}
                skeleton={<Skeleton className="h-9 w-full" aria-hidden="true" />}
              >
                <Select
                  value={selectedRoleKey}
                  onValueChange={setSelectedRoleKey}
                  disabled={saving || rolesError || availableRoles.length === 0}
                >
                  <SelectTrigger
                    id={roleSelectId}
                    aria-label={text.initialRole}
                    className="h-9 w-full"
                  >
                    <SelectValue placeholder={text.selectRole} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableRoles.map(role => (
                      <SelectItem key={role.key} value={role.key}>
                        {role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SkeletonTransition>
            </div>
          </div>

          <DataViewerProvider key={companyId}>
            <DataViewer
              columns={columns}
              data={candidateRows}
              pageSize={DEFAULT_PAGE_SIZE}
              totalItems={usersPage.pagination.totalItems}
              loading={loading}
              emptyText={hasSearch ? text.noMatchingMembers : text.allCompanyMembersAlreadyAssigned}
              loadingText={text.loadingUsers}
              errorText={loadError ?? undefined}
              boolLabels={boolLabels}
              stickyHeader
              fitColumnWidths={false}
              layoutKey={`add-company-users:${companyId}`}
              rowKeyField="id"
              selectedRowKeys={selectedUserIds}
              onRowSelectionChange={handleRowSelectionChange}
              onSelectAllRows={handleSelectAllRows}
              selectAllAriaLabel={text.selectAllUsersOnPage}
              pagination={{
                currentPage: usersPage.pagination.page,
                totalPages: usersPage.pagination.totalPages,
                onPageChange: page => void loadCandidates(page),
                ariaLabel: common.ariaLabels.pagination,
                previousText: common.previous,
                nextText: common.next,
                goToPageText: common.ariaLabels.goToPage,
              }}
            />
          </DataViewerProvider>
        </div>

        <ModalFooter
          leadingContent={
            <StatItem icon={ListChecks} iconTooltip={text.selectedUsersCount}>
              {usersPage.pagination.totalItems > 0
                ? `${selectedUserIds.size} / ${usersPage.pagination.totalItems}`
                : selectedUserIds.size}
            </StatItem>
          }
          secondaryText={common.cancel}
          secondaryColor="danger"
          onSecondary={onClose}
          secondaryDisabled={saving}
          primaryText={common.add}
          onPrimary={() => void handleSubmit()}
          primaryDisabled={
            saving ||
            selectedUserIds.size === 0 ||
            !selectedRoleKey ||
            rolesError ||
            availableRoles.length === 0
          }
          primaryLoading={saving}
        />
      </DialogContent>
    </Dialog>
  );
}
