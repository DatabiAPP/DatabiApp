'use client';

import { useCallback, useEffect, useState } from 'react';
import { createManagedUser, getManagedUsers, getPlatformCapabilities } from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import type { ManagedUser } from '@ikxvxn/databi-sharedtypes';

export default function GestionDeUsuariosPage() {
  const text = getLocaleTexts().pages.authorizationAdmin;
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading');
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [form, setForm] = useState({ email: '', name: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async (signal?: AbortSignal) => {
    setLoadingUsers(true);
    try {
      setUsers(await getManagedUsers(undefined, signal));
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
        await loadUsers(controller.signal);
        if (!controller.signal.aborted) setAccess('allowed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccess('error');
      });
    return () => controller.abort();
  }, [currentUserId, loadUsers]);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const created = await createManagedUser(form);
      setForm({ email: '', name: '', password: '' });
      setSuccess(created.emailVerified ? text.userCreated : text.userCreatedPending);
      await loadUsers();
    } catch (requestError: unknown) {
      setError(requestError instanceof ApiError ? requestError.message : text.saveError);
    } finally {
      setSaving(false);
    }
  };

  if (access === 'loading') return <p className="p-6">{text.loading}</p>;
  if (access === 'denied') return <p role="alert" className="p-6">{text.denied}</p>;
  if (access === 'error') return <p role="alert" className="p-6">{text.loadError}</p>;

  return (
    <div className="flex flex-1 flex-col gap-6 p-4">
      <SeccionTitleGroup title={text.usersTitle} description={text.usersDescription} />
      <form onSubmit={onSubmit} className="grid max-w-2xl gap-4 rounded-lg border p-5">
        <label className="grid gap-2 text-sm">
          {text.name}
          <Input
            required
            maxLength={200}
            autoComplete="name"
            value={form.name}
            onChange={event => setForm(current => ({ ...current, name: event.target.value }))}
          />
        </label>
        <label className="grid gap-2 text-sm">
          {text.email}
          <Input
            required
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={event => setForm(current => ({ ...current, email: event.target.value }))}
          />
        </label>
        <label className="grid gap-2 text-sm">
          {text.initialPassword}
          <Input
            required
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={event => setForm(current => ({ ...current, password: event.target.value }))}
          />
        </label>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        {success ? <p role="status" className="text-sm text-green-700">{success}</p> : null}
        <Button type="submit" disabled={saving}>
          {saving ? text.loading : text.createUser}
        </Button>
      </form>

      <section className="grid max-w-4xl gap-3">
        <h2 className="text-lg font-semibold">{text.usersList}</h2>
        {loadingUsers ? <p>{text.loading}</p> : users.map(user => (
          <div key={user.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
            <div>
              <p className="font-medium">{user.name}</p>
              <p className="text-sm text-muted-foreground">{user.email}</p>
            </div>
            <span className="text-sm text-muted-foreground">
              {user.emailVerified ? text.emailVerified : text.emailPending}
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}
