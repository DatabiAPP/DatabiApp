'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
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
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/loading-state';
import { DataPagination } from '@/components/dataPagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { addSessionCompany, selectCurrentCompanyId } from '@/store/authSlice';
import {
  DEFAULT_PAGE_SIZE,
  type IPaginatedResponse,
  type ManagedUser,
} from '@ikxvxn/databi-sharedtypes';

export default function GestionDeUsuariosPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.authorizationAdmin;
  const common = locale.common;
  const dispatch = useAppDispatch();
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const activeCompanyId = useAppSelector(selectCurrentCompanyId);
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading');
  const [selfAssignmentActor, setSelfAssignmentActor] = useState<string | null>(null);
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
        setSelfAssignmentActor(capabilities.includes('memberships:manage:any_company')
          ? currentUserId ?? null
          : null);
        await loadUsers(1, controller.signal);
        if (!controller.signal.aborted) setAccess('allowed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccess('error');
      });
    return () => controller.abort();
  }, [currentUserId, loadUsers]);

  const onCreated = () => {
    setTargetCompanyId(null);
    toast.success(text.userCreatedPending);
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
      toast.success(text.userDeleted);
      await loadUsers(usersPage.pagination.page);
      return true;
    } catch (requestError: unknown) {
      setDeleteError(requestError instanceof ApiError ? requestError.message : text.loadError);
      return false;
    }
  };

  if (access === 'loading') return <LoadingState label={text.loading} className="p-6" />;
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
            setTargetCompanyId(activeCompanyId);
          }}
        >
          {text.createUser}
        </Button>
      </div>
      <section className="grid w-full gap-3">
        <h2 className="text-lg font-semibold">{text.usersList}</h2>
        {loadingUsers ? <LoadingState label={text.loadingUsers} className="py-2" /> : null}
        {usersLoadError ? (
          <DismissibleNotice
            variant="error"
            closeLabel={common.close}
            onDismiss={() => setUsersLoadError(null)}
          >
            {usersLoadError}
          </DismissibleNotice>
        ) : null}
        {!loadingUsers && usersPage.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">{text.noUsers}</p>
        ) : null}
        {usersPage.data.length > 0 ? (
          <Table
            containerClassName="min-h-0 max-h-[60vh] w-full overflow-auto rounded-lg border bg-card [scrollbar-gutter:stable]"
            className="h-auto min-w-[980px] table-fixed text-sm"
          >
            <colgroup>
              <col style={{ width: '150px' }} />
              <col style={{ width: '210px' }} />
              <col style={{ width: '260px' }} />
              <col style={{ width: '140px' }} />
              <col style={{ width: '220px' }} />
            </colgroup>
            <TableHeader className="bg-muted/50 [&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-muted">
              <TableRow>
                <TableHead className="h-11 px-4">{text.name}</TableHead>
                <TableHead className="h-11 px-4">{text.email}</TableHead>
                <TableHead className="h-11 px-4">{text.userCompanies}</TableHead>
                <TableHead className="h-11 px-4">{text.userStatus}</TableHead>
                <TableHead className="h-11 px-4 text-right">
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
                      {user.id === currentUserId ? (
                        <span className="inline-flex rounded-full border bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                          {text.currentUser}
                        </span>
                      ) : null}
                      {(user.id !== currentUserId || user.id === selfAssignmentActor) ? (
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
                      ) : null}
                      <div className="size-9 shrink-0">
                        {user.id !== currentUserId ? (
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
                        ) : null}
                      </div>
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
          onCreated={onCreated}
        />
      ) : null}

      {userToManage ? (
        <ManageUserCompaniesModal
          user={userToManage}
          onClose={() => setUserToManage(null)}
          onChanged={(companyId, action) => {
            if (action === 'add' && userToManage.id === currentUserId) {
              dispatch(addSessionCompany({ userId: userToManage.id, companyId }));
            }
            void handlePageChange(usersPage.pagination.page);
          }}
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
        {deleteError ? (
          <DismissibleNotice
            variant="error"
            closeLabel={common.close}
            onDismiss={() => setDeleteError(null)}
          >
            {deleteError}
          </DismissibleNotice>
        ) : null}
      </ConfirmModal>
    </div>
  );
}
