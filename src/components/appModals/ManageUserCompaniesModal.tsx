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
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LoadingState } from '@/components/ui/loading-state';
import { getLocaleTexts } from '@/i18n';

interface Props {
  user: ManagedUser;
  onClose: () => void;
  onChanged: () => void;
}

export default function ManageUserCompaniesModal({ user, onClose, onChanged }: Props) {
  const { common, pages: { authorizationAdmin: text } } = getLocaleTexts();
  const [options, setOptions] = useState<UserMembershipOption[] | null>(null);
  const [selectedRoleKeys, setSelectedRoleKeys] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<UserMembershipOption | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setOptions(null);
    setSelectedRoleKeys({});
    setError(null);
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
      onChanged();
      try {
        setOptions(await getUserMembershipOptions(user.id));
      } catch {
        setOptions(null);
        setError(text.companyAccessRefreshError);
      }
    } finally {
      setSaving(false);
    }
  };

  const memberships = options?.filter(option => option.roleKey !== null) ?? [];
  const available = options?.filter(option => option.canAdd) ?? [];
  const roleSelect = (option: UserMembershipOption) => (
    <label className="grid min-w-40 gap-1 text-sm">
      <span>{text.selectRole}</span>
      <select
        aria-label={`${text.selectRole}: ${option.companyName}`}
        className="h-9 rounded-md border bg-background px-2"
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
      <DialogContent className="general-modal-container max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{text.manageUserCompanies}</DialogTitle>
          <DialogDescription>{text.manageUserCompaniesDescription(user.name)}</DialogDescription>
        </DialogHeader>
        {!options && !error ? <LoadingState label={text.loadingMemberships} /> : null}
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
            <section className="grid gap-2">
              <h3 className="text-sm font-semibold">{text.currentUserCompanies}</h3>
              {memberships.length === 0 ? <p className="text-sm text-muted-foreground">{text.noUserCompanies}</p> : null}
              {memberships.map(option => (
                <div key={option.companyId} className="rounded-md border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="break-all font-medium">{option.companyName}</p>
                      <p className="text-sm text-muted-foreground">
                        {option.assignableRoles.find(role => role.key === option.roleKey)?.name ??
                          option.roleKey}
                      </p>
                    </div>
                    {option.canUpdate ? (
                      <div className="flex flex-wrap items-end gap-2">
                        {roleSelect(option)}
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
                      </div>
                    ) : null}
                    {option.canRemove ? (
                      <Button type="button" size="sm" variant="outline"
                        disabled={saving || pendingRemoval !== null}
                        onClick={() => setPendingRemoval(option)}>
                        {text.removeCompanyAccess}
                      </Button>
                    ) : !option.canUpdate ? (
                      <span className="text-sm text-muted-foreground">
                        {option.protectedLastAdmin ? text.lastAdminProtected : text.membershipReadOnly}
                      </span>
                    ) : null}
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
            </section>
            <section className="grid gap-2">
              <h3 className="text-sm font-semibold">{text.availableUserCompanies}</h3>
              {available.length === 0 ? <p className="text-sm text-muted-foreground">{text.noAvailableUserCompanies}</p> : null}
              {available.map(option => (
                <div key={option.companyId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                  <p className="break-all font-medium">{option.companyName}</p>
                  <div className="flex flex-wrap items-end gap-2">
                    {roleSelect(option)}
                    <Button type="button" size="sm" variant="outline" disabled={saving || pendingRemoval !== null}
                      onClick={() => void changeMembership(option, 'add')}>{text.addCompanyAccess}</Button>
                  </div>
                </div>
              ))}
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
