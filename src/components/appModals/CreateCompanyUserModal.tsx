'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ManagedUser } from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import { createCompanyUser, getCompanyRoles } from '@/api/authorizationService';
import { getCompanies } from '@/api/companyService';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { LoadingState } from '@/components/ui/loading-state';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { getLocaleTexts } from '@/i18n';
import { getEntityId } from '@/lib/utils';
import ModalFooter from './ModalFooter';

type Props = {
  companyId: string;
  title: string;
  onClose: () => void;
  onCreated: (user: ManagedUser) => void;
};

export default function CreateCompanyUserModal({ companyId, title, onClose, onCreated }: Props) {
  const { common, pages: { authorizationAdmin: text } } = getLocaleTexts();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState({ email: '', name: '', roleKey: '' });
  const [company, setCompany] = useState<{ id: string; name: string } | null>(null);
  const [companyError, setCompanyError] = useState(false);
  const [roles, setRoles] = useState<{ key: string; name: string }[]>([]);
  const [rolesError, setRolesError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const companyName = company?.id === companyId ? company.name : null;

  useEffect(() => {
    const controller = new AbortController();
    getCompanyRoles(companyId, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        const highestLevel = Math.max(...result.map(role => role.hierarchyLevel), 0);
        const selectable = result.filter(role => role.hierarchyLevel < highestLevel);
        setRoles(selectable);
        setForm(current => ({
          ...current,
          roleKey: selectable.some(role => role.key === current.roleKey)
            ? current.roleKey
            : selectable.find(role => role.key === 'employee')?.key ?? selectable[0]?.key ?? '',
        }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setRolesError(true);
      });
    getCompanies([companyId], controller.signal)
      .then(companies => {
        if (controller.signal.aborted) return;
        const name = companies.find(item => getEntityId(item) === companyId)?.name?.trim();
        if (name) setCompany({ id: companyId, name });
        else setCompanyError(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCompanyError(true);
      });
    return () => controller.abort();
  }, [companyId]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!companyName || saving) return;
    setError(null);
    setSaving(true);
    let created: ManagedUser;
    try {
      created = await createCompanyUser({ companyId, ...form });
    } catch (requestError: unknown) {
      setError(
        requestError instanceof ApiError
          ? requestError.status === 403 ? text.createCompanyUserDenied : requestError.message
          : text.saveError
      );
      setSaving(false);
      return;
    }
    onCreated(created);
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="general-modal-container flex max-h-[90vh] w-[95vw] max-w-md flex-col overflow-y-auto sm:w-full">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text.createCompanyUserDescription}</DialogDescription>
        </DialogHeader>
        <form ref={formRef} onSubmit={onSubmit} className="grid gap-4">
          <dl className="grid gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <dt className="text-muted-foreground">{text.accountCompany}</dt>
              <dd className="break-words font-medium">
                {companyError ? (
                  <span role="alert" className="text-destructive">{text.accountCompanyLoadError}</span>
                ) : companyName ? (
                  <span>{companyName}</span>
                ) : (
                  <LoadingState label={text.loadingAccountCompany} className="text-sm" />
                )}
              </dd>
            </div>
            <div className="min-w-32">
              <dt className="text-muted-foreground">{text.initialRole}</dt>
              <dd>
                <select
                  required
                  aria-label={text.initialRole}
                  className="mt-1 h-9 max-w-full rounded-md border bg-background px-2 font-medium"
                  disabled={saving || rolesError || roles.length === 0}
                  value={form.roleKey}
                  onChange={event => setForm(current => ({ ...current, roleKey: event.target.value }))}
                >
                  {roles.map(role => <option key={role.key} value={role.key}>{role.name}</option>)}
                </select>
                {form.roleKey === 'analyst' ? (
                  <p className="mt-1 max-w-64 text-xs text-muted-foreground">{text.analystRoleDescription}</p>
                ) : null}
              </dd>
            </div>
          </dl>
          <label className="grid gap-2 text-sm">
            {text.name}
            <Input required maxLength={200} autoComplete="name" disabled={saving} value={form.name}
              onChange={event => setForm(current => ({ ...current, name: event.target.value }))} />
          </label>
          <label className="grid gap-2 text-sm">
            {text.email}
            <Input required type="email" autoComplete="email" disabled={saving} value={form.email}
              onChange={event => setForm(current => ({ ...current, email: event.target.value }))} />
          </label>
          {rolesError ? (
            <DismissibleNotice
              variant="error"
              closeLabel={common.close}
              onDismiss={() => setRolesError(false)}
            >
              {text.rolesLoadError}
            </DismissibleNotice>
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
        </form>
        <ModalFooter
          primaryText={title}
          secondaryText={common.cancel}
          onPrimary={() => formRef.current?.requestSubmit()}
          onSecondary={onClose}
          primaryDisabled={saving || !companyName || !form.roleKey || rolesError || roles.length === 0}
          primaryLoading={saving}
          secondaryDisabled={saving}
          secondaryColor="primary"
        />
      </DialogContent>
    </Dialog>
  );
}
