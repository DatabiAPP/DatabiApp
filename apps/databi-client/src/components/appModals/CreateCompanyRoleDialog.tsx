'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/api/apiClient';
import {
  createCompanyRole,
  getDelegableCompanyPermissions,
  updateCompanyRole,
  type CompanyRolePermission,
  type CustomCompanyRole,
} from '@/api/authorizationService';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { TableState } from '@/components/tableState';
import { getLocaleTexts } from '@/i18n';

const permissionKey = ({ resourceKey, actionKey }: CompanyRolePermission) =>
  JSON.stringify([resourceKey, actionKey]);

export default function CreateCompanyRoleDialog({ companyId, role, trigger, onClose, onSaved }: {
  companyId: string;
  role?: CustomCompanyRole;
  trigger: HTMLButtonElement;
  onClose: () => void;
  onSaved: (role: CustomCompanyRole) => void;
}) {
  const { common, pages: { authorizationAdmin: text } } = getLocaleTexts();
  const [name, setName] = useState(role?.name ?? '');
  const [permissions, setPermissions] = useState<CompanyRolePermission[] | null>(null);
  const [selected, setSelected] = useState(() => new Set(role?.permissions.map(permissionKey)));
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const chosen = permissions?.filter(permission => selected.has(permissionKey(permission)));

  useEffect(() => {
    const controller = new AbortController();
    getDelegableCompanyPermissions(companyId, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setPermissions(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [companyId]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !name.trim() || !chosen?.length) return;
    setError(null);
    setSaving(true);
    try {
      const payload = { companyId, name: name.trim(), permissions: chosen };
      if (role) {
        await updateCompanyRole(role.key, payload);
        onSaved({ ...role, name: payload.name, permissions: chosen });
      } else {
        onSaved(await createCompanyRole(payload));
      }
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent
        className="general-modal-container flex min-h-[50vh] max-h-[90vh] w-[95vw] flex-col overflow-y-auto sm:w-full sm:max-w-4xl"
        onCloseAutoFocus={event => {
          event.preventDefault();
          trigger.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{role ? text.editCompanyRole : text.createCompanyRole}</DialogTitle>
          <DialogDescription>{role ? text.editCompanyRoleDescription : text.createCompanyRoleDescription}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <label className="grid gap-2 text-sm">
            {text.companyRoleName}
            <Input required maxLength={100} disabled={saving} value={name}
              onChange={event => setName(event.target.value)} />
          </label>
          <fieldset disabled={saving} className="grid gap-2 text-sm">
            <legend className="mb-2 font-medium">{text.delegablePermissions}</legend>
            {loadError ? (
              <p role="alert" className="text-destructive">{text.delegablePermissionsLoadError}</p>
            ) : permissions === null ? (
              <div role="status" aria-busy="true" className="flex min-h-0 flex-1">
                <TableState
                  icon={<Spinner className="size-8 text-muted-foreground" />}
                  text={text.loadingDelegablePermissions}
                  className="h-auto flex-1 py-6"
                />
              </div>
            ) : permissions.length === 0 ? (
              <p className="text-muted-foreground">{text.noDelegablePermissions}</p>
            ) : permissions.map(permission => {
              const { resourceKey, actionKey } = permission;
              const key = permissionKey(permission);
              return (
                <label key={key} className="flex items-start gap-2">
                  <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary"
                    checked={selected.has(key)}
                    onChange={event => {
                      const { checked } = event.target;
                      setSelected(current => {
                        const next = new Set(current);
                        if (checked) next.add(key);
                        else next.delete(key);
                        return next;
                      });
                    }} />
                  {`${text.resources[resourceKey] ?? resourceKey} — ${text.actions[actionKey] ?? actionKey}`}
                </label>
              );
            })}
          </fieldset>
          {error ? (
            <DismissibleNotice variant="error" closeLabel={common.close} onDismiss={() => setError(null)}>
              {error}
            </DismissibleNotice>
          ) : null}
          <Button type="submit" disabled={saving || !name.trim() || !chosen?.length} aria-busy={saving}>
            {saving ? <Spinner aria-hidden="true" /> : null}
            {role ? common.save : text.createCompanyRole}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
