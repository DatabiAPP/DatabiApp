'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  getCompanyAssignments,
  getCompanyPermissions,
  getCompanyRoles,
  getManagedUsers,
  getPlatformCapabilities,
  removeCompanyAssignment,
  setCompanyAssignment,
} from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import { Button } from '@/components/ui/button';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { selectCurrentCompanyId } from '@/store/authSlice';
import type {
  AuthorizationRoleDefinition,
  CompanyRoleAssignment,
  ManagedUser,
} from '@ikxvxn/databi-sharedtypes';

export default function RolesDeUsuarioPage() {
  const text = getLocaleTexts().pages.authorizationAdmin;
  const companyId = useAppSelector(selectCurrentCompanyId);
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'no-company' | 'error'>('loading');
  const [roles, setRoles] = useState<AuthorizationRoleDefinition[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [assignments, setAssignments] = useState<CompanyRoleAssignment[]>([]);
  const [userId, setUserId] = useState('');
  const [roleKey, setRoleKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const loadAssignments = useCallback(async (signal?: AbortSignal) => {
    if (!companyId) return;
    setAssignments(await getCompanyAssignments(companyId, signal));
  }, [companyId]);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    if (!companyId) {
      setAccess('no-company');
      setRoles([]);
      setUsers([]);
      setAssignments([]);
      return () => controller.abort();
    }

    setAccess('loading');
    getPlatformCapabilities(controller.signal)
      .then(async ({ capabilities }) => {
        if (controller.signal.aborted) return;
        if (!capabilities.includes('users:manage')) {
          setAccess('denied');
          return;
        }
        const effective = await getCompanyPermissions(companyId, controller.signal);
        const canAssign = effective.permissions.some(
          permission =>
            permission.resource === 'company_membership' && permission.action === 'assign'
        );
        if (!canAssign) {
          setAccess('denied');
          return;
        }
        const [availableRoles, availableUsers, currentAssignments] = await Promise.all([
          getCompanyRoles(companyId, controller.signal),
          getManagedUsers(undefined, controller.signal),
          getCompanyAssignments(companyId, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setRoles(availableRoles);
        setUsers(availableUsers);
        setAssignments(currentAssignments);
        setRoleKey(availableRoles[0]?.key ?? '');
        setAccess('allowed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccess('error');
      });
    return () => controller.abort();
  }, [companyId, currentUserId]);

  const saveAssignment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!companyId || !userId || !roleKey) return;
    setError(null);
    setSavingUserId(userId);
    try {
      await setCompanyAssignment({ companyId, userId, roleKey });
      await loadAssignments();
      setUserId('');
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
    } finally {
      setSavingUserId(null);
    }
  };

  const removeAssignment = async (target: CompanyRoleAssignment) => {
    if (!companyId || !window.confirm(text.removeAssignment)) return;
    setError(null);
    setSavingUserId(target.userId);
    try {
      await removeCompanyAssignment(companyId, target.userId);
      await loadAssignments();
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
    } finally {
      setSavingUserId(null);
    }
  };

  if (access === 'loading') return <p className="p-6">{text.loading}</p>;
  if (access === 'no-company') return <p className="p-6">{text.companyRequired}</p>;
  if (access === 'denied') return <p role="alert" className="p-6">{text.denied}</p>;
  if (access === 'error') return <p role="alert" className="p-6">{text.loadError}</p>;

  return (
    <div className="flex flex-1 flex-col gap-6 p-4">
      <SeccionTitleGroup title={text.rolesTitle} description={text.rolesDescription} />
      <form onSubmit={saveAssignment} className="grid max-w-3xl gap-4 rounded-lg border p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid gap-2 text-sm">
          {text.selectUser}
          <select
            required
            value={userId}
            onChange={event => setUserId(event.target.value)}
            className="h-10 rounded-md border bg-background px-3"
          >
            <option value="">{text.selectUser}</option>
            {users.map(user => (
              <option key={user.id} value={user.id}>{user.name} — {user.email}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-2 text-sm">
          {text.selectRole}
          <select
            required
            value={roleKey}
            onChange={event => setRoleKey(event.target.value)}
            className="h-10 rounded-md border bg-background px-3"
          >
            {roles.map(role => <option key={role.key} value={role.key}>{role.name}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={!users.length || !roles.length || savingUserId !== null}>
          {text.assignRole}
        </Button>
      </form>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <section className="grid max-w-4xl gap-3">
        <h2 className="text-lg font-semibold">{text.assignedUsers}</h2>
        {assignments.length === 0 ? <p className="text-sm text-muted-foreground">{text.noAssignments}</p> : null}
        {assignments.map(assignment => (
          <div key={assignment.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <div>
              <p className="font-medium">{assignment.name}</p>
              <p className="text-sm text-muted-foreground">{assignment.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm">{roles.find(role => role.key === assignment.roleKey)?.name ?? assignment.roleKey}</span>
              <Button
                type="button"
                variant="outline"
                disabled={savingUserId !== null}
                onClick={() => void removeAssignment(assignment)}
              >
                {text.removeAssignment}
              </Button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
