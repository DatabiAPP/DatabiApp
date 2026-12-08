'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import {
  getCompanyAssignments,
  getCompanyRoles,
  type CustomCompanyRole,
  type HierarchicalAuthorizationRole,
  removeCompanyAssignment,
  setCompanyAssignment,
} from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import { getCompanies } from '@/api/companyService';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import CompanyCustomRolesTab from '@/components/companies/CompanyCustomRolesTab';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/loading-state';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { useAppSelector } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { getLocaleTexts } from '@/i18n';
import { getEntityId } from '@/lib/utils';
import { selectCurrentCompanyId } from '@/store/authSlice';
import { Pencil, UserMinus } from 'lucide-react';
import type { CompanyRoleAssignment } from '@ikxvxn/databi-sharedtypes';

export default function RolesDeUsuarioPage() {
  const companyId = useAppSelector(selectCurrentCompanyId);
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const sessionKey = useAppSelector(state => state.auth.session?.expiresAt);
  if (!companyId) return <p className="p-6">{getLocaleTexts().pages.authorizationAdmin.companyRequired}</p>;
  return <CompanyRoles key={`${currentUserId}:${companyId}:${sessionKey}`} companyId={companyId} currentUserId={currentUserId} />;
}

function CompanyRoles({ companyId, currentUserId }: { companyId: string; currentUserId?: string }) {
  const locale = getLocaleTexts();
  const text = locale.pages.authorizationAdmin;
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading');
  const {
    status: permissionsStatus,
    hasPermission,
  } = useCompanyPermissions();
  const [roles, setRoles] = useState<HierarchicalAuthorizationRole[]>([]);
  const tabsId = useId();
  const [activeTab, setActiveTab] = useState<'users' | 'customRoles'>('users');
  const [companyName, setCompanyName] = useState<string | null>(null);
  const [companyNameError, setCompanyNameError] = useState(false);
  const [assignments, setAssignments] = useState<CompanyRoleAssignment[]>([]);
  const [editing, setEditing] = useState<CompanyRoleAssignment | null>(null);
  const [assignmentToRemove, setAssignmentToRemove] = useState<CompanyRoleAssignment | null>(null);
  const [roleKey, setRoleKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const canReadUsers = hasPermission('company_membership', 'read');
  const canUpdateUsers = hasPermission('company_membership', 'update');
  const canDeleteUsers = hasPermission('company_membership', 'delete');
  const actorAssignment = assignments.find(assignment => assignment.userId === currentUserId);
  const actorRole = roles.find(role => role.key === actorAssignment?.roleKey);
  const canAdministerCompanyRoles = canUpdateUsers && actorAssignment?.roleKey === 'admin';
  const showCustomRoles = canAdministerCompanyRoles && activeTab === 'customRoles';
  const highestRoleLevel = Math.max(...roles.map(role => role.hierarchyLevel), 0);
  const isTopLevelRole = actorRole?.hierarchyLevel === highestRoleLevel && highestRoleLevel > 0;
  const assignableRoles = roles.filter(role =>
    role.key !== editing?.roleKey &&
    actorRole !== undefined &&
    (role.hierarchyLevel < actorRole.hierarchyLevel ||
      (editing && isTopLevelRole && role.hierarchyLevel === highestRoleLevel))
  );
  const canManageRole = (roleKey: string) => {
    const targetRole = roles.find(role => role.key === roleKey);
    return !!actorRole && !!targetRole &&
      (actorRole.hierarchyLevel > targetRole.hierarchyLevel || isTopLevelRole);
  };

  const loadAssignments = useCallback(async (signal?: AbortSignal) => {
    setAssignments(await getCompanyAssignments(companyId, signal));
  }, [companyId]);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    setAccess('loading');
    if (permissionsStatus === 'loading') return () => controller.abort();
    if (permissionsStatus === 'error') {
      setAccess('error');
      return () => controller.abort();
    }
    if (permissionsStatus === 'idle' || !canReadUsers) {
      setAccess('denied');
      return () => controller.abort();
    }

    Promise.all([
      getCompanyRoles(companyId, controller.signal),
      getCompanyAssignments(companyId, controller.signal),
    ])
      .then(([availableRoles, currentAssignments]) => {
        if (controller.signal.aborted) return;
        setRoles(availableRoles);
        setAssignments(currentAssignments);
        setAccess('allowed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccess('error');
      });
    return () => controller.abort();
  }, [canReadUsers, companyId, currentUserId, permissionsStatus]);

  useEffect(() => {
    const controller = new AbortController();
    getCompanies([companyId], controller.signal)
      .then(companies => {
        if (controller.signal.aborted) return;
        const name = companies.find(company => getEntityId(company) === companyId)?.name?.trim();
        if (name) setCompanyName(name);
        else setCompanyNameError(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCompanyNameError(true);
      });
    return () => controller.abort();
  }, [companyId]);

  const saveAssignment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || !roleKey || savingUserId !== null || !canUpdateUsers) return;
    setError(null);
    setSavingUserId(editing.userId);
    try {
      await setCompanyAssignment({ companyId, userId: editing.userId, roleKey });
      setEditing(null);
      toast.success(text.roleUpdated);
      try {
        await loadAssignments();
      } catch {
        setError(text.loadError);
      }
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
    } finally {
      setSavingUserId(null);
    }
  };

  const confirmRemoveAssignment = async () => {
    if (!companyId || !assignmentToRemove || !canDeleteUsers) return false;
    setError(null);
    setSavingUserId(assignmentToRemove.userId);
    try {
      await removeCompanyAssignment(companyId, assignmentToRemove.userId);
      toast.success(text.companyMemberAccessRemoved(
        assignmentToRemove.name ?? assignmentToRemove.email ?? '',
        companyName ?? companyId
      ));
      try {
        await loadAssignments();
      } catch {
        setError(text.loadError);
      }
      return true;
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
      return false;
    } finally {
      setSavingUserId(null);
    }

  };

  const topLevelMembersCount = assignments.filter(assignment =>
    roles.find(role => role.key === assignment.roleKey)?.hierarchyLevel === highestRoleLevel
  ).length;

  if (access === 'loading') return <LoadingState label={text.loading} className="p-6" />;
  if (access === 'denied') return <p role="alert" className="p-6">{text.denied}</p>;
  if (access === 'error') return <p role="alert" className="p-6">{text.loadError}</p>;

  return (
    <div className="flex flex-1 flex-col gap-6 p-4">
      <SeccionTitleGroup
        title={companyName ? text.rolesCompanyTitle(companyName) : text.rolesTitle}
        description={text.rolesDescription}
        balancedSpacing
      />
      {companyNameError ? <p role="alert" className="text-sm text-destructive">{text.rolesCompanyNameError}</p> : null}
      {!editing && !assignmentToRemove && error ? (
        <DismissibleNotice
          variant="error"
          closeLabel={locale.common.close}
          onDismiss={() => setError(null)}
        >
          {error}
        </DismissibleNotice>
      ) : null}
      {canAdministerCompanyRoles ? (
        <div role="tablist" aria-label={text.rolesTitle} className="flex flex-wrap gap-2 border-b">
          {([
            { key: 'users', label: text.assignedUsers },
            { key: 'customRoles', label: text.customCompanyRoles },
          ] as const).map(({ key, label }) => (
            <button key={key} type="button" role="tab"
              id={`${tabsId}-${key}`}
              aria-controls={`${tabsId}-${key}-panel`}
              aria-selected={activeTab === key}
              tabIndex={activeTab === key ? 0 : -1}
              className={`border-b-2 px-3 py-2 text-sm font-medium ${
                activeTab === key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
              }`}
              onClick={() => setActiveTab(key)}
              onKeyDown={event => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === 'Home' ? 'users' : event.key === 'End' ? 'customRoles'
                  : key === 'users' ? 'customRoles' : 'users';
                setActiveTab(next);
                document.getElementById(`${tabsId}-${next}`)?.focus();
              }}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <section
        id={canAdministerCompanyRoles ? `${tabsId}-users-panel` : undefined}
        role={canAdministerCompanyRoles ? 'tabpanel' : undefined}
        aria-labelledby={canAdministerCompanyRoles ? `${tabsId}-users` : undefined}
        hidden={showCustomRoles}
        className={showCustomRoles ? 'hidden' : 'grid w-full gap-3'}
      >
        <h2 className="text-lg font-semibold">{text.assignedUsers}</h2>
        {assignments.length === 0 ? <p className="text-sm text-muted-foreground">{text.noAssignments}</p> : null}
        {assignments.length > 0 ? (
            <Table
              containerClassName="w-full overflow-x-auto rounded-lg border bg-card"
              className="h-auto min-w-[640px] text-sm"
            >
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="h-11 w-[27%] px-4">{text.name}</TableHead>
                  <TableHead className="h-11 w-[40%] px-4">{text.email}</TableHead>
                  <TableHead className="h-11 w-[20%] px-4">{text.role}</TableHead>
                  <TableHead className="h-11 w-[13%] px-4 text-right">
                    <span className="sr-only">{text.userActions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map(assignment => {
                  const assignmentRole = roles.find(role => role.key === assignment.roleKey);
                  const isLastTopRole =
                    assignmentRole?.hierarchyLevel === highestRoleLevel && topLevelMembersCount <= 1;
                  const canManageTarget =
                    assignment.userId !== currentUserId && canManageRole(assignment.roleKey);

                  return (
                    <TableRow key={assignment.userId}>
                      <TableCell className="whitespace-normal px-4 py-3 font-medium">{assignment.name}</TableCell>
                      <TableCell className="whitespace-normal break-all px-4 py-3 text-muted-foreground">{assignment.email}</TableCell>
                      <TableCell className="px-4 py-3">
                        <span className="inline-flex rounded-full border bg-muted/50 px-2.5 py-1 text-xs font-medium">
                          {assignmentRole?.name ?? assignment.roleKey}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {canUpdateUsers && canManageTarget ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="text-primary hover:bg-primary/10 hover:text-primary"
                                  aria-label={`${text.changeRole}: ${assignment.name}`}
                                  disabled={savingUserId !== null}
                                  onClick={() => {
                                    setError(null);
                                    setRoleKey('');
                                    setEditing(assignment);
                                  }}
                                >
                                  <Pencil className="size-4" aria-hidden="true" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="top">{text.changeRole}</TooltipContent>
                            </Tooltip>
                          ) : null}
                          {canDeleteUsers && canManageTarget && !isLastTopRole ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                  aria-label={`${text.removeAssignment}: ${assignment.name}`}
                                  disabled={savingUserId !== null}
                                  onClick={() => {
                                    setError(null);
                                    setAssignmentToRemove(assignment);
                                  }}
                                >
                                  <UserMinus className="size-4" aria-hidden="true" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="top">{text.removeAssignment}</TooltipContent>
                            </Tooltip>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
        ) : null}
      </section>

      {canAdministerCompanyRoles ? (
        <section id={`${tabsId}-customRoles-panel`} role="tabpanel"
          aria-labelledby={`${tabsId}-customRoles`} hidden={!showCustomRoles}>
          {showCustomRoles ? (
            <CompanyCustomRolesTab
              companyId={companyId}
              roles={roles.filter((role): role is CustomCompanyRole => role.permissions !== undefined)}
              assignments={assignments}
              onSaved={role => setRoles(current => current.some(existing => existing.key === role.key)
                ? current.map(existing => existing.key === role.key ? role : existing)
                : [...current, role])}
              onDeleted={roleKey => setRoles(current => current.filter(role => role.key !== roleKey))}
            />
          ) : null}
        </section>
      ) : null}

      <Dialog open={editing !== null} onOpenChange={open => {
        if (!open && savingUserId === null) {
          setEditing(null);
          setError(null);
        }
      }}>
        <DialogContent className="general-modal-container max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{text.changeRole}</DialogTitle>
            <DialogDescription>{`${editing?.name ?? ''} — ${editing?.email ?? ''}`}</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveAssignment} className="grid gap-4">
            <label className="grid gap-2 text-sm">
              {text.selectRole}
              <select
                required
                disabled={savingUserId !== null || assignableRoles.length === 0}
                value={roleKey}
                onChange={event => setRoleKey(event.target.value)}
                className="h-10 rounded-md border bg-background px-3"
              >
                <option value="">{text.selectRole}</option>
                {assignableRoles.map(role => <option key={role.key} value={role.key}>{role.name}</option>)}
              </select>
            </label>
            {error ? (
              <DismissibleNotice
                variant="error"
                closeLabel={locale.common.close}
                onDismiss={() => setError(null)}
              >
                {error}
              </DismissibleNotice>
            ) : null}
            <Button
              type="submit"
              disabled={!roleKey || savingUserId !== null}
              aria-busy={savingUserId !== null}
            >
              {savingUserId !== null ? <Spinner aria-hidden="true" /> : null}
              {text.changeRole}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmModal
        open={assignmentToRemove !== null}
        onOpenChange={open => {
          if (!open) setAssignmentToRemove(null);
        }}
        intent={ConfirmModalIntent.Delete}
        title={text.removeAssignment}
        description={assignmentToRemove
          ? text.confirmCompanyMemberRemoval(
            assignmentToRemove.name ?? assignmentToRemove.email ?? '',
            companyName ?? companyId
          )
          : undefined}
        confirmText={text.removeAssignment}
        cancelText={getLocaleTexts().common.cancel}
        onConfirm={confirmRemoveAssignment}
      >
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </ConfirmModal>

    </div>
  );
}
