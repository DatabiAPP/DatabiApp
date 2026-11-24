'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Trash2 } from 'lucide-react';
import {
  deleteManagedUser,
  getManagedUsersPage,
  getPlatformCapabilities,
  type ManagedUserWithMemberships,
} from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import CreateCompanyUserModal from '@/components/appModals/CreateCompanyUserModal';
import ManageUserCompaniesModal from '@/components/appModals/ManageUserCompaniesModal';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/dataPagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { selectCurrentCompanyId } from '@/store/authSlice';
import {
  DEFAULT_PAGE_SIZE,
  type IPaginatedResponse,
  type ManagedUser,
} from '@ikxvxn/databi-sharedtypes';

export default function GestionDeUsuariosPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.authorizationAdmin;
  const common = locale.common;
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const activeCompanyId = useAppSelector(selectCurrentCompanyId);
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading');
  const [usersPage, setUsersPage] = useState<IPaginatedResponse<ManagedUserWithMemberships>>({
    data: [],
    pagination: {
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
      totalItems: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    },
  });
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersLoadError, setUsersLoadError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [targetCompanyId, setTargetCompanyId] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<ManagedUser | null>(null);
  const [userToManage, setUserToManage] = useState<ManagedUser | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadUsers = useCallback(async (page: number, signal?: AbortSignal) => {
    setLoadingUsers(true);
    setUsersLoadError(null);
    try {
      setUsersPage(await getManagedUsersPage(page, DEFAULT_PAGE_SIZE, signal));
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getPlatformCapabilities(controller.signal)
      .then(async ({ capabilities }) => {
        if (controller.signal.aborted) return;
        if (!capabilities.includes('users:manage')) {
          setAccess('denied');
          return;
        }
        await loadUsers(1, controller.signal);
        if (!controller.signal.aborted) setAccess('allowed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccess('error');
      });
    return () => controller.abort();
  }, [currentUserId, loadUsers]);

  const onCreated = async (created: ManagedUser) => {
    setTargetCompanyId(null);
    setSuccess(created.emailVerified ? text.userCreated : text.userCreatedPending);
    try {
      await loadUsers(1);
    } catch {
      setUsersLoadError(text.loadError);
    }
  };

  const handlePageChange = async (page: number) => {
    try {
      await loadUsers(page);
    } catch {
      setUsersLoadError(text.loadError);
    }
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return false;
    setDeleteError(null);
    try {
      await deleteManagedUser(userToDelete.id);
      setSuccess(text.userDeleted);
      await loadUsers(usersPage.pagination.page);
      return true;
    } catch (requestError: unknown) {
      setDeleteError(requestError instanceof ApiError ? requestError.message : text.loadError);
      return false;
    }
  };

  if (access === 'loading') return <p className="p-6">{text.loading}</p>;
  if (access === 'denied') return <p role="alert" className="p-6">{text.denied}</p>;
  if (access === 'error') return <p role="alert" className="p-6">{text.loadError}</p>;

  return (
    <div className="flex flex-1 flex-col gap-6 p-4">
      <SeccionTitleGroup title={text.usersTitle} description={text.usersDescription} />
      <div className="flex w-full flex-wrap items-center justify-end gap-3">
        {!activeCompanyId ? <p className="text-sm text-muted-foreground">{text.createUserCompanyRequired}</p> : null}
        <Button
          type="button"
          disabled={!activeCompanyId}
          onClick={() => {
            if (!activeCompanyId) return;
            setSuccess(null);
            setTargetCompanyId(activeCompanyId);
          }}
        >
          {text.createUser}
        </Button>
      </div>
      {success ? <p role="status" className="text-sm text-green-700">{success}</p> : null}

      <section className="grid w-full gap-3">
        <h2 className="text-lg font-semibold">{text.usersList}</h2>
        {loadingUsers ? <p>{text.loading}</p> : null}
        {usersLoadError ? <p role="alert" className="text-sm text-destructive">{usersLoadError}</p> : null}
        {!loadingUsers && usersPage.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">{text.noUsers}</p>
        ) : null}
        {usersPage.data.length > 0 ? (
          <Table
            containerClassName="w-full overflow-x-auto rounded-lg border bg-card"
            className="h-auto min-w-[960px] text-sm"
          >
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="h-11 w-[17%] px-4">{text.name}</TableHead>
                <TableHead className="h-11 w-[25%] px-4">{text.email}</TableHead>
                <TableHead className="h-11 w-[24%] px-4">{text.userCompanies}</TableHead>
                <TableHead className="h-11 w-[12%] px-4">{text.userStatus}</TableHead>
                <TableHead className="h-11 w-[22%] px-4 text-right">
                  <span className="sr-only">{text.userActions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usersPage.data.map(user => (
                <TableRow key={user.id}>
                  <TableCell className="whitespace-normal px-4 py-3 font-medium">{user.name}</TableCell>
                  <TableCell className="whitespace-normal break-all px-4 py-3 text-muted-foreground">{user.email}</TableCell>
                  <TableCell className="px-4 py-3">
                    {user.memberships.length ? (
                      <ul className="flex flex-wrap gap-1">
                        {user.memberships.map(company => (
                          <li key={company.companyId} className="max-w-64 break-words rounded-md bg-muted px-2 py-1 text-xs">
                            {company.companyName}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-sm text-muted-foreground">{text.noUserCompanies}</span>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        user.emailVerified
                          ? 'border-green-500/30 bg-green-500/10 text-green-700'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-800'
                      }`}
                    >
                      {user.emailVerified ? text.emailVerified : text.emailPending}
                    </span>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        aria-label={`${text.manageUserCompanies}: ${user.name}`}
                        onClick={() => setUserToManage(user)}
                      >
                        <Building2 className="size-4" aria-hidden="true" />
                        {text.manageUserCompanies}
                      </Button>
                      {user.id === currentUserId ? (
                        <span className="text-xs text-muted-foreground">{text.currentUser}</span>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`${text.deleteUser}: ${user.name}`}
                          title={text.deleteUser}
                          onClick={() => {
                            setDeleteError(null);
                            setUserToDelete(user);
                          }}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
        {usersPage.pagination.totalItems > 0 ? (
          <DataPagination
            currentPage={usersPage.pagination.page}
            totalPages={usersPage.pagination.totalPages}
            onPageChange={page => void handlePageChange(page)}
            ariaLabel={common.ariaLabels.pagination}
            previousText={common.previous}
            nextText={common.next}
            goToPageText={common.ariaLabels.goToPage}
            disabled={loadingUsers}
          />
        ) : null}
      </section>

      {targetCompanyId ? (
        <CreateCompanyUserModal
          key={targetCompanyId}
          companyId={targetCompanyId}
          title={text.createUser}
          onClose={() => setTargetCompanyId(null)}
          onCreated={created => void onCreated(created)}
        />
      ) : null}

      {userToManage ? (
        <ManageUserCompaniesModal
          user={userToManage}
          onClose={() => setUserToManage(null)}
          onChanged={() => void handlePageChange(usersPage.pagination.page)}
        />
      ) : null}

      <ConfirmModal
        open={userToDelete !== null}
        onOpenChange={open => {
          if (!open) {
            setUserToDelete(null);
            setDeleteError(null);
          }
        }}
        intent={ConfirmModalIntent.Delete}
        title={text.deleteUserTitle}
        description={
          userToDelete
            ? `${text.deleteUserDescription} (${userToDelete.name} — ${userToDelete.email})`
            : text.deleteUserDescription
        }
        confirmText={text.deleteUser}
        cancelText={common.cancel}
        onConfirm={confirmDeleteUser}
      >
        {deleteError ? <p role="alert" className="text-sm text-destructive">{deleteError}</p> : null}
      </ConfirmModal>
    </div>
  );
}
