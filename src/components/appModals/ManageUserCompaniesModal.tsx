'use client';

import { useEffect, useState } from 'react';
import type { ManagedUser } from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import {
  assignCompanyUsers,
  getUserMembershipOptions,
  removeCompanyAssignment,
  type UserMembershipOption,
} from '@/api/authorizationService';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getLocaleTexts } from '@/i18n';

interface Props {
  user: ManagedUser;
  onClose: () => void;
  onChanged: () => void;
}

export default function ManageUserCompaniesModal({ user, onClose, onChanged }: Props) {
  const { common, pages: { authorizationAdmin: text } } = getLocaleTexts();
  const [options, setOptions] = useState<UserMembershipOption[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<UserMembershipOption | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getUserMembershipOptions(user.id, controller.signal)
      .then(result => { if (!controller.signal.aborted) setOptions(result); })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(requestError instanceof ApiError ? requestError.message : text.loadError);
        }
      });
    return () => controller.abort();
  }, [text.loadError, user.id]);

  const changeMembership = async (option: UserMembershipOption, remove: boolean) => {
    if (saving || (remove ? !option.canRemove : !option.canAdd)) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      try {
        if (remove) await removeCompanyAssignment(option.companyId, user.id);
        else await assignCompanyUsers({ companyId: option.companyId, userIds: [user.id], roleKey: 'employee' });
      } catch (requestError: unknown) {
        setError(requestError instanceof ApiError ? requestError.message : text.saveError);
        return;
      }

      setPendingRemoval(null);
      setNotice(remove ? text.companyAccessRemoved(option.companyName) : text.companyAccessAdded(option.companyName));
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

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="general-modal-container max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{text.manageUserCompanies}</DialogTitle>
          <DialogDescription>{text.manageUserCompaniesDescription(user.name)}</DialogDescription>
        </DialogHeader>
        {!options && !error ? <p role="status">{text.loading}</p> : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        {notice ? <p role="status" className="text-sm">{notice}</p> : null}
        {options ? (
          <>
            <section className="grid gap-2">
              <h3 className="text-sm font-semibold">{text.currentUserCompanies}</h3>
              {memberships.length === 0 ? <p className="text-sm text-muted-foreground">{text.noUserCompanies}</p> : null}
              {memberships.map(option => (
                <div key={option.companyId} className="rounded-md border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="break-all font-medium">{option.companyName}</p>
                    {option.canRemove ? (
                      <Button type="button" size="sm" variant="outline"
                        disabled={saving || pendingRemoval !== null}
                        onClick={() => setPendingRemoval(option)}>
                        {text.removeCompanyAccess}
                      </Button>
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        {option.protectedLastAdmin ? text.lastAdminProtected : text.membershipReadOnly}
                      </span>
                    )}
                  </div>
                  {pendingRemoval?.companyId === option.companyId ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <p className="text-sm">{text.confirmCompanyAccessRemoval(option.companyName)}</p>
                      <Button type="button" size="sm" variant="destructive" disabled={saving}
                        onClick={() => void changeMembership(option, true)}>{text.removeCompanyAccess}</Button>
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
                  <Button type="button" size="sm" variant="outline" disabled={saving || pendingRemoval !== null}
                    onClick={() => void changeMembership(option, false)}>{text.addCompanyAccess}</Button>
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
