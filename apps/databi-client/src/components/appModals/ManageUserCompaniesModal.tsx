'use client';

import { useEffect, useState } from 'react';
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
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/dataPagination';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { LoadingState } from '@/components/ui/loading-state';
import { Spinner } from '@/components/ui/spinner';
import { TableState } from '@/components/tableState';
import { getLocaleTexts } from '@/i18n';

interface Props {
  user: ManagedUser;
  onClose: () => void;
  onChanged: (companyId: string, action: 'add' | 'update' | 'remove') => void;
}

const companyRowClass = 'grid min-w-0 gap-2 @sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] @sm:items-center';
const roleActionsClass = 'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2';
const COMPANIES_PER_PAGE = 5;

const isMembership = (option: UserMembershipOption) => option.roleKey !== null;
const isAvailable = (option: UserMembershipOption) => option.canAdd;
const pageCount = (length: number) => Math.max(1, Math.ceil(length / COMPANIES_PER_PAGE));
const pageItems = (items: UserMembershipOption[], page: number) =>
  items.slice((page - 1) * COMPANIES_PER_PAGE, page * COMPANIES_PER_PAGE);

export default function ManageUserCompaniesModal({ user, onClose, onChanged }: Props) {
  const { common, pages: { authorizationAdmin: text, companySwitcher: searchText } } = getLocaleTexts();
  const [options, setOptions] = useState<UserMembershipOption[] | null>(null);
  const [selectedRoleKeys, setSelectedRoleKeys] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<UserMembershipOption | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [membershipsPage, setMembershipsPage] = useState(1);
  const [availablePage, setAvailablePage] = useState(1);
  const query = search.trim().toLocaleLowerCase();
  const matchesSearch = (option: UserMembershipOption) => option.companyName.toLocaleLowerCase().includes(query);

  useEffect(() => {
    const controller = new AbortController();
    setOptions(null);
    setSelectedRoleKeys({});
    setError(null);
    setSearch('');
    setMembershipsPage(1);
    setAvailablePage(1);
    getUserMembershipOptions(user.id, controller.signal)
      .then(result => { if (!controller.signal.aborted) setOptions(result); })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(requestError instanceof ApiError ? requestError.message : text.loadError);
        }
      });
    return () => controller.abort();
  }, [text.loadError, user.id]);

  useEffect(() => {
    if (!options) return;
    setSelectedRoleKeys(current => {
      const next = { ...current };
      for (const option of options) {
        const selectedRole = next[option.companyId];
        const selectedRoleIsAvailable =
          selectedRole && option.assignableRoles.some(role => role.key === selectedRole);
        next[option.companyId] =
          selectedRoleIsAvailable
            ? selectedRole
            : option.roleKey ??
              option.assignableRoles.find(role => role.key === 'employee')?.key ??
              option.assignableRoles[0]?.key ??
              '';
      }
      return next;
    });
  }, [options]);

  const changeMembership = async (
    option: UserMembershipOption,
    action: 'add' | 'update' | 'remove'
  ) => {
    if (
      saving ||
      (action === 'add' && !option.canAdd) ||
      (action === 'update' && !option.canUpdate) ||
      (action === 'remove' && !option.canRemove)
    ) return;
    const roleKey = selectedRoleKeys[option.companyId] ?? option.roleKey ?? '';
    if (action !== 'remove' && !roleKey) return;
    setSaving(true);
    setError(null);
    try {
      try {
        if (action === 'remove') {
          await removeCompanyAssignment(option.companyId, user.id);
        } else if (action === 'update') {
          await setCompanyAssignment({ companyId: option.companyId, userId: user.id, roleKey });
        } else {
          await assignCompanyUsers({ companyId: option.companyId, userIds: [user.id], roleKey });
        }
      } catch (requestError: unknown) {
        setError(requestError instanceof ApiError ? requestError.message : text.saveError);
        return;
      }

      setPendingRemoval(null);
      toast.success(
        action === 'remove'
          ? text.companyAccessRemoved(option.companyName)
          : action === 'update'
            ? text.roleUpdated
            : text.companyAccessAdded(option.companyName)
      );
      onChanged(option.companyId, action);
      try {
        const refreshed = await getUserMembershipOptions(user.id);
        const matching = refreshed.filter(matchesSearch);
        setOptions(refreshed);
        setMembershipsPage(page => Math.min(page, pageCount(matching.filter(isMembership).length)));
        setAvailablePage(page => Math.min(page, pageCount(matching.filter(isAvailable).length)));
      } catch {
        setOptions(null);
        setError(text.companyAccessRefreshError);
      }
    } finally {
      setSaving(false);
    }
  };

  const matching = options?.filter(matchesSearch) ?? [];
  const memberships = matching.filter(isMembership);
  const available = matching.filter(isAvailable);
  const membershipsPages = pageCount(memberships.length);
  const availablePages = pageCount(available.length);
  const paginationLabels = {
    previousText: common.previous,
    nextText: common.next,
    goToPageText: common.ariaLabels.goToPage,
    disabled: saving || pendingRemoval !== null,
  };
  const roleSelect = (option: UserMembershipOption) => (
    <label className="grid min-w-0 gap-1 text-sm">
      <span>{text.selectRole}</span>
      <select
        aria-label={`${text.selectRole}: ${option.companyName}`}
        className="h-9 w-full min-w-0 rounded-md border bg-background px-2"
        disabled={saving || pendingRemoval !== null || option.assignableRoles.length === 0}
        value={selectedRoleKeys[option.companyId] ?? option.roleKey ?? ''}
        onChange={event => {
          setSelectedRoleKeys(current => ({
            ...current,
            [option.companyId]: event.target.value,
          }));
        }}
      >
        {option.assignableRoles.map(role => (
          <option key={role.key} value={role.key}>{role.name}</option>
        ))}
      </select>
    </label>
  );

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="general-modal-container flex min-h-[50vh] max-h-[90vh] w-[95vw] flex-col overflow-y-auto sm:w-full sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{text.manageUserCompanies}</DialogTitle>
          <DialogDescription>{text.manageUserCompaniesDescription(user.name)}</DialogDescription>
        </DialogHeader>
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
          <DismissibleNotice
            variant="error"
            closeLabel={common.close}
            onDismiss={() => setError(null)}
          >
            {error}
          </DismissibleNotice>
        ) : null}
        {saving ? <LoadingState label={text.savingMembership} /> : null}
        {options ? (
          <>
            <Input type="search" aria-label={searchText.searchCompany} placeholder={searchText.searchCompany}
              value={search} disabled={paginationLabels.disabled}
              onChange={event => {
                setSearch(event.target.value);
                setMembershipsPage(1);
                setAvailablePage(1);
              }} />
            <section className="@container grid min-w-0 gap-2">
              <h3 className="text-sm font-semibold">{text.currentUserCompanies}</h3>
              {memberships.length === 0 ? (
                <p className="text-sm text-muted-foreground">{query ? searchText.noMatchingCompanies : text.noUserCompanies}</p>
              ) : null}
              {pageItems(memberships, membershipsPage).map(option => (
                <div key={option.companyId} className="rounded-md border p-3">
                  <div className={companyRowClass}>
                    <div className="min-w-0">
                      <p className="break-words font-medium">{option.companyName}</p>
                      <p className="text-sm text-muted-foreground">
                        {option.assignableRoles.find(role => role.key === option.roleKey)?.name ??
                          option.roleKey}
                      </p>
                    </div>
                    <div className="grid min-w-0 gap-2">
                      {option.canUpdate ? roleSelect(option) : null}
                      {option.canUpdate || option.canRemove ? (
                        <div className="flex flex-wrap justify-start gap-2">
                          {option.canUpdate ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={
                                saving ||
                                !selectedRoleKeys[option.companyId] ||
                                selectedRoleKeys[option.companyId] === option.roleKey
                              }
                              onClick={() => void changeMembership(option, 'update')}
                            >
                              {text.changeRole}
                            </Button>
                          ) : null}
                          {option.canRemove ? (
                            <Button type="button" size="sm" variant="outline"
                              disabled={saving || pendingRemoval !== null}
                              onClick={() => setPendingRemoval(option)}>
                              {text.removeCompanyAccess}
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          {option.protectedLastAdmin ? text.lastAdminProtected : text.membershipReadOnly}
                        </span>
                      )}
                    </div>
                  </div>
                  {pendingRemoval?.companyId === option.companyId ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <p className="text-sm">{text.confirmCompanyAccessRemoval(option.companyName)}</p>
                      <Button type="button" size="sm" variant="destructive" disabled={saving}
                        onClick={() => void changeMembership(option, 'remove')}>{text.removeCompanyAccess}</Button>
                      <Button type="button" size="sm" variant="outline" disabled={saving}
                        onClick={() => setPendingRemoval(null)}>{common.cancel}</Button>
                    </div>
                  ) : null}
                </div>
              ))}
              {membershipsPages > 1 ? (
                <DataPagination {...paginationLabels} currentPage={membershipsPage} totalPages={membershipsPages}
                  onPageChange={setMembershipsPage} ariaLabel={text.currentUserCompaniesPagination} />
              ) : null}
            </section>
            <section className="@container grid min-w-0 gap-2">
              <h3 className="text-sm font-semibold">{text.availableUserCompanies}</h3>
              {available.length > 0 ? <p className="text-sm text-muted-foreground">{text.availableUserCompaniesDescription}</p> : null}
              {available.length === 0 ? (
                <p className="text-sm text-muted-foreground">{query ? searchText.noMatchingCompanies : text.noAvailableUserCompanies}</p>
              ) : null}
              {pageItems(available, availablePage).map(option => (
                <div key={option.companyId} className={`${companyRowClass} rounded-md border p-3`}>
                  <p className="min-w-0 break-words font-medium">{option.companyName}</p>
                  <div className={roleActionsClass}>
                    {roleSelect(option)}
                    <Button type="button" size="sm" variant="outline" disabled={saving || pendingRemoval !== null}
                      onClick={() => void changeMembership(option, 'add')}>{text.addCompanyAccess}</Button>
                  </div>
                </div>
              ))}
              {availablePages > 1 ? (
                <DataPagination {...paginationLabels} currentPage={availablePage} totalPages={availablePages}
                  onPageChange={setAvailablePage} ariaLabel={text.availableUserCompaniesPagination} />
              ) : null}
            </section>
          </>
        ) : null}
        <Button type="button" variant="outline" className="justify-self-end" disabled={saving} onClick={onClose}>
          {common.close}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
