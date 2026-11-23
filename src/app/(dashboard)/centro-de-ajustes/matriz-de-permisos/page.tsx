'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  getAuthorizationPolicy,
  getPlatformCapabilities,
  restoreAuthorizationPolicy,
  updateAuthorizationPolicy,
} from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import { Button } from '@/components/ui/button';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import type {
  AuthorizationGrant,
  AuthorizationPolicyResponse,
} from '@ikxvxn/databi-sharedtypes';

const LOCKED_RESOURCES = new Set(['company_settings', 'company_membership']);

const grantKey = (grant: AuthorizationGrant) =>
  `${grant.roleKey}:${grant.resourceKey}:${grant.actionKey}`;

export default function MatrizDePermisosPage() {
  const text = getLocaleTexts().pages.authorizationAdmin;
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading');
  const [policy, setPolicy] = useState<AuthorizationPolicyResponse | null>(null);
  const [draft, setDraft] = useState<AuthorizationGrant[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getPlatformCapabilities(controller.signal)
      .then(async ({ capabilities }) => {
        if (controller.signal.aborted) return;
        if (!capabilities.includes('policy:manage')) {
          setAccess('denied');
          return;
        }
        const current = await getAuthorizationPolicy(controller.signal);
        if (controller.signal.aborted) return;
        setPolicy(current);
        setDraft(current.grants);
        setAccess('allowed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccess('error');
      });
    return () => controller.abort();
  }, []);

  const savedKeys = useMemo(
    () => new Set(policy?.grants.map(grantKey) ?? []),
    [policy]
  );
  const draftKeys = useMemo(() => new Set(draft.map(grantKey)), [draft]);
  const hasChanges =
    savedKeys.size !== draftKeys.size || [...savedKeys].some(key => !draftKeys.has(key));
  const actions = [
    ...new Set(policy?.catalog.flatMap(entry => entry.actions) ?? []),
  ];

  const toggleGrant = (grant: AuthorizationGrant) => {
    if (LOCKED_RESOURCES.has(grant.resourceKey)) return;
    setError(null);
    setSuccess(null);
    setDraft(current =>
      current.some(item => grantKey(item) === grantKey(grant))
        ? current.filter(item => grantKey(item) !== grantKey(grant))
        : [...current, grant]
    );
  };

  const save = async () => {
    if (!policy || !hasChanges) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await updateAuthorizationPolicy({
        expectedRevision: policy.revision,
        grants: draft,
      });
      setPolicy(updated);
      setDraft(updated.grants);
      setSuccess(text.matrixSaved);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof ApiError && requestError.status === 409
          ? text.matrixConflict
          : requestError instanceof ApiError
            ? requestError.message
            : text.saveError
      );
    } finally {
      setSaving(false);
    }
  };

  const restore = async (revision: number) => {
    if (!policy || !window.confirm(text.confirmRestore)) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await restoreAuthorizationPolicy(revision, policy.revision);
      setPolicy(updated);
      setDraft(updated.grants);
      setSuccess(text.matrixSaved);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof ApiError && requestError.status === 409
          ? text.matrixConflict
          : requestError instanceof ApiError
            ? requestError.message
            : text.saveError
      );
    } finally {
      setSaving(false);
    }
  };

  if (access === 'loading') return <p className="p-6">{text.loading}</p>;
  if (access === 'denied') return <p role="alert" className="p-6">{text.denied}</p>;
  if (access === 'error' || !policy) return <p role="alert" className="p-6">{text.loadError}</p>;

  return (
    <div className="flex flex-1 flex-col gap-6 p-4">
      <SeccionTitleGroup title={text.matrixTitle} description={text.matrixDescription} />
      <p className="rounded-md border border-amber-500/40 bg-amber-50 p-4 text-sm text-amber-950">
        {text.matrixWarning}
      </p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {success ? <p role="status" className="text-sm text-green-700">{success}</p> : null}

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="bg-muted">
              <th className="border p-3 text-left">{text.role}</th>
              <th className="border p-3 text-left">{text.resource}</th>
              {actions.map(action => (
                <th key={action} className="border p-3 text-center">{text.actions[action]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {policy.roles.flatMap(role =>
              policy.catalog.map(entry => (
                <tr key={`${role.key}:${entry.resourceKey}`}>
                  <th className="border p-3 text-left font-medium">{role.name}</th>
                  <th className="border p-3 text-left font-medium">
                    {text.resources[entry.resourceKey]}
                  </th>
                  {actions.map(action => {
                      if (!entry.actions.includes(action)) {
                        return <td key={action} className="border p-3" />;
                      }
                      const grant = {
                        roleKey: role.key,
                        resourceKey: entry.resourceKey,
                        actionKey: action,
                      };
                      const key = grantKey(grant);
                      const checked = draftKeys.has(key);
                      const locked = LOCKED_RESOURCES.has(entry.resourceKey);
                      return (
                        <td key={key} className="border p-3 text-center">
                          <label className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={locked || saving}
                              onChange={() => toggleGrant(grant)}
                              aria-label={`${role.name}: ${text.resources[entry.resourceKey]} — ${text.actions[action]}`}
                            />
                            {locked ? <span className="sr-only">{text.protectedPermission}</span> : null}
                          </label>
                        </td>
                      );
                    })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={!hasChanges || saving} onClick={() => void save()}>
          {saving ? text.loading : text.saveMatrix}
        </Button>
        {hasChanges ? (
          <Button type="button" variant="outline" disabled={saving} onClick={() => setDraft(policy.grants)}>
            {getLocaleTexts().common.cancel}
          </Button>
        ) : null}
      </div>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">{text.revisionHistory}</h2>
        {policy.history.map(revision => (
          <div key={revision.revision} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <span>
              {revision.revision} · {new Date(revision.createdAt).toLocaleString()}
            </span>
            {revision.revision !== policy.revision ? (
              <Button
                type="button"
                variant="outline"
                disabled={saving || hasChanges}
                onClick={() => void restore(revision.revision)}
              >
                {text.restoreRevision}
              </Button>
            ) : null}
          </div>
        ))}
      </section>
    </div>
  );
}
