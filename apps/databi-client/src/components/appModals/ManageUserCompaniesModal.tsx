'use client';

import { useCallback, useDeferredValue, useEffect, useId, useMemo, useState } from 'react';
import { Building2, Plus, SearchX, ShieldCheck, Trash2, User } from 'lucide-react';
import type { ManagedUser } from '@ikxvxn/databi-sharedtypes';
import { toast } from 'sonner';
import { ApiError } from '@/api/apiClient';
import {
  assignCompanyUsers,
  getUserMembershipOptions,
  removeCompanyAssignment,
  setCompanyAssignment,
  type UserMembershipOption,
} from '@/api/authorizationService';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import ModalFooter from '@/components/appModals/ModalFooter';
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import { DataPagination } from '@/components/dataPagination';
import { EntityListCard } from '@/components/entityListCard';
import { SearchInput } from '@/components/searchInput';
import { StatItem } from '@/components/statItem';
import { TableState } from '@/components/tableState';
import { ActionButton } from '@/components/ui/action-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { StatusConfig } from '@/config/pagesSchema';
import { getLocaleTexts } from '@/i18n';

interface Props {
  user: ManagedUser;
  companyId?: string;
  onClose: () => void;
  onChanged: (companyId: string, action: 'add' | 'update' | 'remove') => void;
}

const COMPANIES_PER_PAGE = 5;

const LINKED_COMPANY_STATUS: StatusConfig = {
  label: '',
  variant: 'default',
  bgColor: 'bg-[var(--color-ok)]',
  iconColor: 'text-white',
  icon: Building2,
};

const AVAILABLE_COMPANY_STATUS: StatusConfig = {
  label: '',
  variant: 'secondary',
  bgColor: 'bg-[var(--color-inactive)]',
  iconColor: 'text-white',
  icon: Building2,
};

const pageCount = (length: number) => Math.max(1, Math.ceil(length / COMPANIES_PER_PAGE));
const pageItems = (items: UserMembershipOption[], page: number) =>
  items.slice((page - 1) * COMPANIES_PER_PAGE, page * COMPANIES_PER_PAGE);

function defaultRoleForOption(option: UserMembershipOption): string {
  return (
    option.assignableRoles.find(role => role.key === 'analyst')?.key ??
    option.assignableRoles.find(role => role.key === 'employee')?.key ??
    option.assignableRoles[0]?.key ??
    ''
  );
}

export default function ManageUserCompaniesModal({ user, companyId, onClose, onChanged }: Props) {
  const { common, pages: { authorizationAdmin: text, companySwitcher: searchText } } = getLocaleTexts();
  const searchInputId = useId();
  const [options, setOptions] = useState<UserMembershipOption[] | null>(null);
  const [pendingRoleChoices, setPendingRoleChoices] = useState<Record<string, string>>({});
  const [busyCompanyId, setBusyCompanyId] = useState<string | null>(null);
  const [companyToRemove, setCompanyToRemove] = useState<UserMembershipOption | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [membershipsPage, setMembershipsPage] = useState(1);
  const [availablePage, setAvailablePage] = useState(1);
  const query = deferredSearch.trim().toLocaleLowerCase();

  const applyOptions = useCallback((result: UserMembershipOption[]) => {
    const nextChoices: Record<string, string> = {};
    for (const option of result) {
      nextChoices[option.companyId] = option.roleKey ?? defaultRoleForOption(option);
    }
    setOptions(result);
    setPendingRoleChoices(nextChoices);
  }, []);

  const refreshOptions = useCallback(
    async (signal?: AbortSignal) => {
      const refreshed = await getUserMembershipOptions(user.id, signal, companyId);
      if (signal?.aborted) return;
      applyOptions(refreshed);
    },
    [applyOptions, companyId, user.id]
  );

  useEffect(() => {
    const controller = new AbortController();
    setOptions(null);
    setPendingRoleChoices({});
    setBusyCompanyId(null);
    setCompanyToRemove(null);
    setDeleteError(null);
    setError(null);
    setSearch('');
    setMembershipsPage(1);
    setAvailablePage(1);
    refreshOptions(controller.signal).catch((requestError: unknown) => {
      if (!controller.signal.aborted) {
        setError(requestError instanceof ApiError ? requestError.message : text.loadError);
      }
    });
    return () => controller.abort();
  }, [refreshOptions, text.loadError]);

  const handleRoleUpdate = async (option: UserMembershipOption, nextRoleKey: string) => {
    if (busyCompanyId !== null || !option.canUpdate || nextRoleKey === option.roleKey) return;
    setBusyCompanyId(option.companyId);
    setError(null);
    try {
      await setCompanyAssignment({
        companyId: option.companyId,
        userId: user.id,
        roleKey: nextRoleKey,
      });
      onChanged(option.companyId, 'update');
      toast.success(text.roleUpdated);
      try {
        await refreshOptions();
      } catch {
        setError(text.companyAccessRefreshError);
      }
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
      try {
        await refreshOptions();
      } catch {
        setError(text.companyAccessRefreshError);
      }
    } finally {
      setBusyCompanyId(null);
    }
  };

  const handleLinkCompany = async (option: UserMembershipOption) => {
    const roleKey = pendingRoleChoices[option.companyId] ?? defaultRoleForOption(option);
    if (busyCompanyId !== null || !option.canAdd || !roleKey) return;
    setBusyCompanyId(option.companyId);
    setError(null);
    try {
      await assignCompanyUsers({
        companyId: option.companyId,
        userIds: [user.id],
        roleKey,
      });
      onChanged(option.companyId, 'add');
      toast.success(text.companyAccessAdded(option.companyName));
      try {
        await refreshOptions();
      } catch {
        setError(text.companyAccessRefreshError);
      }
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
      try {
        await refreshOptions();
      } catch {
        setError(text.companyAccessRefreshError);
      }
    } finally {
      setBusyCompanyId(null);
    }
  };

  const handleConfirmRemoval = async () => {
    if (!companyToRemove || busyCompanyId !== null) return false;
    const target = companyToRemove;
    setBusyCompanyId(target.companyId);
    setDeleteError(null);
    setError(null);
    try {
      await removeCompanyAssignment(target.companyId, user.id);
      onChanged(target.companyId, 'remove');
      toast.success(text.companyAccessRemoved(target.companyName));
      try {
        await refreshOptions();
      } catch {
        setError(text.companyAccessRefreshError);
      }
      return true;
    } catch (requestError: unknown) {
      setDeleteError(requestError instanceof ApiError ? requestError.message : text.saveError);
      try {
        await refreshOptions();
      } catch {
        setError(text.companyAccessRefreshError);
      }
      return false;
    } finally {
      setBusyCompanyId(null);
    }
  };

  // Search filters ONLY available companies (Empresas actuales always shows all linked companies).
  const memberships = useMemo(
    () => (options ?? []).filter(option => option.roleKey !== null),
    [options]
  );
  const available = useMemo(
    () =>
      (options ?? []).filter(
        option =>
          option.roleKey === null &&
          option.canAdd &&
          option.companyName.toLocaleLowerCase().includes(query)
      ),
    [options, query]
  );

  const membershipsPages = pageCount(memberships.length);
  const availablePages = pageCount(available.length);
  const safeMembershipsPage = Math.min(membershipsPage, membershipsPages);
  const safeAvailablePage = Math.min(availablePage, availablePages);
  const isBusy = busyCompanyId !== null;
  const paginationLabels = {
    previousText: common.previous,
    nextText: common.next,
    goToPageText: common.ariaLabels.goToPage,
    disabled: isBusy,
  };

  const roleSelect = (option: UserMembershipOption, prefix: string, isLinked: boolean) => {
    const selectId = `${prefix}-${option.companyId}`;
    const value = isLinked
      ? option.roleKey ?? ''
      : pendingRoleChoices[option.companyId] ?? defaultRoleForOption(option);
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Label htmlFor={selectId} className="sr-only">
          {`${text.selectRole}: ${option.companyName}`}
        </Label>
        <Select
          value={value}
          disabled={isBusy || option.assignableRoles.length === 0}
          onValueChange={nextValue => {
            if (isLinked) {
              void handleRoleUpdate(option, nextValue);
            } else {
              setPendingRoleChoices(current => ({ ...current, [option.companyId]: nextValue }));
            }
          }}
        >
          <SelectTrigger
            id={selectId}
            aria-label={`${text.selectRole}: ${option.companyName}`}
            className="h-9 w-full min-w-0"
          >
            <SelectValue placeholder={text.selectRole} />
          </SelectTrigger>
          <SelectContent>
            {option.assignableRoles.map(role => (
              <SelectItem key={role.key} value={role.key}>
                {role.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !isBusy) onClose(); }}>
      <SearchableListModalContent
        title={text.manageUserCompanies}
        description={
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle">
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex shrink-0" aria-label={text.subtitleUserTooltip}>
                  <User className="size-3.5 shrink-0" aria-hidden="true" />
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">{text.subtitleUserTooltip}</TooltipContent>
            </Tooltip>
            <span className="truncate">{user.name}</span>
          </span>
        }
        icon={Building2}
        footer={
          <ModalFooter
            leadingContent={
              options ? (
                <StatItem icon={Building2} iconTooltip={text.footerCompaniesTooltip}>
                  {memberships.length}
                </StatItem>
              ) : undefined
            }
            primaryText={common.close}
            onPrimary={onClose}
            primaryDisabled={isBusy}
          />
        }
      >
        {!options && !error ? (
          <div role="status" aria-busy="true" className="flex min-h-0 flex-1">
            <TableState
              icon={<Spinner className="size-8 text-muted-foreground" />}
              text={text.loadingMemberships}
              className="min-h-0 flex-1"
            />
          </div>
        ) : null}

        {error ? (
          <Alert variant="destructive" className="mb-3 shrink-0">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {options ? (
          <div className="databi-reveal flex min-h-0 flex-1 flex-col gap-5 pb-2">
            <section className="flex min-w-0 shrink-0 flex-col gap-2">
              <div className="flex h-5 items-center gap-1.5">
                <h3 className="text-sm font-medium">{text.currentUserCompanies}</h3>
              </div>
              {memberships.length === 0 ? (
                <div className="flex min-h-[62px] items-center justify-center rounded-lg border px-4 text-sm text-muted-foreground">
                  {text.noCompaniesLinkedYet}
                </div>
              ) : null}
              {pageItems(memberships, safeMembershipsPage).map(option => {
                const roleLabel =
                  option.assignableRoles.find(role => role.key === option.roleKey)?.name ??
                  (option.roleKey?.startsWith('company-') ? text.orphanedRoleFallback : option.roleKey);
                const removeDisabled = isBusy || !option.canRemove;
                const removeTooltip = option.protectedLastAdmin
                  ? text.lastAdminProtected
                  : !option.canRemove
                    ? text.membershipReadOnly
                    : text.removeShort;

                return (
                  <EntityListCard
                    key={option.companyId}
                    statusConfig={LINKED_COMPANY_STATUS}
                    statusAriaLabel={option.companyName}
                    ariaLabel={option.companyName}
                    rightContent={
                      <div className="flex w-full min-w-0 items-center justify-end gap-2 sm:w-auto">
                        {option.canUpdate ? (
                          <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
                            {roleSelect(option, 'member-role', true)}
                          </div>
                        ) : null}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex shrink-0">
                              <ActionButton
                                type="button"
                                variant="outline"
                                color="danger"
                                icon={<Trash2 />}
                                aria-label={`${text.removeCompanyAccess}: ${option.companyName}`}
                                disabled={removeDisabled}
                                onClick={() => {
                                  setDeleteError(null);
                                  setCompanyToRemove(option);
                                }}
                              />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-xs whitespace-normal">
                            {removeTooltip}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    }
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="truncate text-sm">{option.companyName}</p>
                      {!option.canUpdate && roleLabel ? (
                        <StatItem icon={ShieldCheck} iconTooltip={text.role}>
                          {roleLabel}
                        </StatItem>
                      ) : null}
                    </div>
                  </EntityListCard>
                );
              })}
              {membershipsPages > 1 ? (
                <DataPagination
                  {...paginationLabels}
                  currentPage={safeMembershipsPage}
                  totalPages={membershipsPages}
                  onPageChange={setMembershipsPage}
                  ariaLabel={text.currentUserCompaniesPagination}
                />
              ) : null}
            </section>

            <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
              <div className="flex shrink-0 flex-col gap-2">
                <div className="flex h-5 items-center gap-1.5">
                  <h3 className="text-sm font-medium">{text.availableUserCompanies}</h3>
                </div>

                <div className="flex shrink-0 flex-col gap-1.5">
                  <Label htmlFor={searchInputId} className="sr-only">{searchText.searchCompany}</Label>
                  <SearchInput
                    id={searchInputId}
                    type="search"
                    value={search}
                    onChange={value => {
                      setSearch(value);
                      setAvailablePage(1);
                    }}
                    placeholder={searchText.searchCompany}
                    ariaLabel={searchText.searchCompany}
                    clearAriaLabel={common.ariaLabels.clearSearch}
                    disabled={isBusy}
                  />
                </div>
              </div>

              {available.length === 0 ? (
                <div className="flex min-h-40 flex-1 rounded-lg border">
                  <TableState
                    icon={query ? <SearchX /> : <Building2 />}
                    text={query ? searchText.noMatchingCompanies : text.noAvailableUserCompanies}
                    className="min-h-0 flex-1"
                  />
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pr-1">
                  {pageItems(available, safeAvailablePage).map(option => (
                    <EntityListCard
                      key={option.companyId}
                      statusConfig={AVAILABLE_COMPANY_STATUS}
                      statusAriaLabel={option.companyName}
                      ariaLabel={option.companyName}
                      rightContent={
                        <div className="flex w-full min-w-0 items-center justify-end gap-2 sm:w-auto">
                          <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
                            {roleSelect(option, 'available-role', false)}
                          </div>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex shrink-0">
                                <ActionButton
                                  type="button"
                                  variant="outline"
                                  color="primary"
                                  icon={<Plus />}
                                  loading={busyCompanyId === option.companyId}
                                  aria-label={`${text.addCompanyAccess}: ${option.companyName}`}
                                  disabled={isBusy || option.assignableRoles.length === 0}
                                  onClick={() => void handleLinkCompany(option)}
                                />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top">{text.linkCompanyShort}</TooltipContent>
                          </Tooltip>
                        </div>
                      }
                    >
                      <p className="truncate text-sm">{option.companyName}</p>
                    </EntityListCard>
                  ))}
                </div>
              )}
              {availablePages > 1 ? (
                <DataPagination
                  {...paginationLabels}
                  currentPage={safeAvailablePage}
                  totalPages={availablePages}
                  onPageChange={setAvailablePage}
                  ariaLabel={text.availableUserCompaniesPagination}
                />
              ) : null}
            </section>
          </div>
        ) : null}

        {/* Explicit user-requested temporary modal-over-modal exception (2026-12-26):
            ConfirmModal over ManageUserCompaniesModal replaces inline expansion until an alternative UX is chosen. */}
        <ConfirmModal
          open={companyToRemove !== null}
          onOpenChange={open => {
            if (!open && !isBusy) {
              setCompanyToRemove(null);
              setDeleteError(null);
            }
          }}
          intent={ConfirmModalIntent.Delete}
          title={text.removeCompanyAccess}
          description={
            companyToRemove
              ? text.confirmCompanyAccessRemoval(companyToRemove.companyName)
              : undefined
          }
          confirmText={text.removeShort}
          onConfirm={handleConfirmRemoval}
        >
          {deleteError ? (
            <p role="alert" className="text-sm text-destructive">
              {deleteError}
            </p>
          ) : null}
        </ConfirmModal>
      </SearchableListModalContent>
    </Dialog>
  );
}
