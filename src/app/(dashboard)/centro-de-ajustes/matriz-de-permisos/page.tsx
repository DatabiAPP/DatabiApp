'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  getAuthorizationPolicy,
  getPlatformCapabilities,
  restoreAuthorizationPolicy,
  updateAuthorizationPolicy,
} from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import { DataPagination } from '@/components/dataPagination';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import { History, Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type {
  AuthorizationGrant,
  AuthorizationPolicyResponse,
} from '@ikxvxn/databi-sharedtypes';

const LOCKED_RESOURCES = new Set(['company_settings']);
const HISTORY_PAGE_SIZE = 5;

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
  const [rolePage, setRolePage] = useState(1);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [revisionToRestore, setRevisionToRestore] = useState<number | null>(null);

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
  const currentRole = policy?.roles[rolePage - 1];
  const historyPageCount = Math.max(1, Math.ceil((policy?.history.length ?? 0) / HISTORY_PAGE_SIZE));
  const visibleHistory = policy?.history.slice(
    (historyPage - 1) * HISTORY_PAGE_SIZE,
    historyPage * HISTORY_PAGE_SIZE
  ) ?? [];

  const describeGrant = (grant: AuthorizationGrant) => {
    const roleName = policy?.roles.find(role => role.key === grant.roleKey)?.name ?? grant.roleKey;
    return `${roleName} · ${text.resources[grant.resourceKey]} · ${text.actions[grant.actionKey]}`;
  };

  const getRevisionDiff = (revisionIndex: number) => {
    if (!policy) return { added: [], removed: [], hasPrevious: false };
    const revision = policy.history[revisionIndex];
    const previous = policy.history[revisionIndex + 1];
    if (!revision || !previous) return { added: [], removed: [], hasPrevious: false };
    const previousKeys = new Set(previous.grants.map(grantKey));
    const currentKeys = new Set(revision.grants.map(grantKey));
    return {
      added: revision.grants
        .filter(grant => !previousKeys.has(grantKey(grant)))
        .map(describeGrant),
      removed: previous.grants
        .filter(grant => !currentKeys.has(grantKey(grant)))
        .map(describeGrant),
      hasPrevious: true,
    };
  };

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
      setRolePage(1);
      setHistoryPage(1);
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
    if (!policy) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await restoreAuthorizationPolicy(revision, policy.revision);
      setPolicy(updated);
      setDraft(updated.grants);
      setHistoryPage(1);
      setSuccess(text.matrixSaved);
      setHistoryOpen(false);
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
      <SeccionTitleGroup
        title={text.matrixTitle}
        description={text.matrixDescription}
        action={
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={text.openRevisionHistory}
            title={text.openRevisionHistory}
            onClick={() => {
              setHistoryPage(1);
              setHistoryOpen(true);
            }}
          >
            <History aria-hidden="true" />
          </Button>
        }
      />
      <p className="rounded-md border border-amber-500/40 bg-amber-50 p-4 text-sm text-amber-950">
        {text.matrixWarning}
      </p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {success ? <p role="status" className="text-sm text-green-700">{success}</p> : null}

      {currentRole ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{text.rolePageTitle(currentRole.name)}</h2>
              <p className="text-sm text-muted-foreground">
                {text.rolePageIndicator(rolePage, policy.roles.length)}
              </p>
            </div>
          </div>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="bg-muted">
                  <th className="border p-3 text-left">{text.resource}</th>
                  {actions.map(action => (
                    <th key={action} className="border p-3 text-center">{text.actions[action]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {policy.catalog.map(entry => (
                  <tr key={`${currentRole.key}:${entry.resourceKey}`}>
                    <th className="border p-3 text-left font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        {text.resources[entry.resourceKey]}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              aria-label={`${text.resource}: ${text.resources[entry.resourceKey]}`}
                            >
                              <Info className="size-3.5" aria-hidden="true" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent
                            side="right"
                            className="max-w-sm whitespace-normal text-left"
                          >
                            {text.resourceDescriptions[entry.resourceKey]}
                          </TooltipContent>
                        </Tooltip>
                      </span>
                    </th>
                    {actions.map(action => {
                      if (!entry.actions.includes(action)) {
                        return <td key={action} className="border p-3" />;
                      }
                      const grant = {
                        roleKey: currentRole.key,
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
                              aria-label={`${currentRole.name}: ${text.resources[entry.resourceKey]} — ${text.actions[action]}`}
                            />
                            {locked ? (
                              <span className="sr-only">{text.protectedPermission}</span>
                            ) : null}
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {policy.roles.length > 1 ? (
            <DataPagination
              currentPage={rolePage}
              totalPages={policy.roles.length}
              onPageChange={setRolePage}
              ariaLabel={text.rolePagination}
              previousText={getLocaleTexts().common.previous}
              nextText={getLocaleTexts().common.next}
              goToPageText={getLocaleTexts().common.ariaLabels.goToPage}
              disabled={saving}
            />
          ) : null}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{text.noRoles}</p>
      )}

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

      <Dialog open={historyOpen} onOpenChange={open => setHistoryOpen(open)}>
        <DialogContent className="general-modal-container max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{text.revisionHistory}</DialogTitle>
            <DialogDescription>{text.historyDescription}</DialogDescription>
          </DialogHeader>
          <section className="grid gap-3">
            {visibleHistory.map(revision => {
              const revisionIndex = policy.history.indexOf(revision);
              const diff = getRevisionDiff(revisionIndex);
              const actor = revision.actorId === 'system' || revision.actorId.startsWith('system:')
                ? text.systemActor
                : revision.actorId;
              return (
                <article
                  key={`${revision.revision}:${revision.createdAt}:${revision.actorId}`}
                  className="grid gap-3 rounded-md border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="grid gap-1">
                      <h3 className="font-semibold">{text.revisionLabel(revision.revision)}</h3>
                      <p className="text-sm text-muted-foreground">
                        {new Date(revision.createdAt).toLocaleString()}
                      </p>
                      <p className="break-all text-xs text-muted-foreground">
                        {text.historyChangedBy}: {actor}
                      </p>
                    </div>
                    {revision.revision !== policy.revision ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={saving || hasChanges}
                        onClick={() => setRevisionToRestore(revision.revision)}
                      >
                        {text.restoreRevision}
                      </Button>
                    ) : null}
                  </div>
                  {!diff.hasPrevious ? (
                    <p className="text-sm text-muted-foreground">
                      {revision.revision === 1 ? text.historyInitial : text.historySnapshot}
                    </p>
                  ) : diff.added.length === 0 && diff.removed.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{text.historyNoPermissionChanges}</p>
                  ) : (
                    <div className="grid gap-2">
                      {diff.added.length > 0 ? (
                        <div>
                          <h4 className="text-sm font-medium text-green-700">{text.historyAdded}</h4>
                          <ul className="list-inside list-disc text-sm">
                            {diff.added.map((change, index) => <li key={`${change}:${index}`}>{change}</li>)}
                          </ul>
                        </div>
                      ) : null}
                      {diff.removed.length > 0 ? (
                        <div>
                          <h4 className="text-sm font-medium text-destructive">{text.historyRemoved}</h4>
                          <ul className="list-inside list-disc text-sm">
                            {diff.removed.map((change, index) => <li key={`${change}:${index}`}>{change}</li>)}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })}
            {policy.history.length === 0 ? (
              <p className="text-sm text-muted-foreground">{text.historyEmpty}</p>
            ) : null}
          </section>
          {policy.history.length > HISTORY_PAGE_SIZE ? (
            <DataPagination
              currentPage={historyPage}
              totalPages={historyPageCount}
              onPageChange={setHistoryPage}
              ariaLabel={text.historyPagination}
              previousText={getLocaleTexts().common.previous}
              nextText={getLocaleTexts().common.next}
              goToPageText={getLocaleTexts().common.ariaLabels.goToPage}
              disabled={saving}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <ConfirmModal
        open={revisionToRestore !== null}
        onOpenChange={open => {
          if (!open) setRevisionToRestore(null);
        }}
        intent={ConfirmModalIntent.Action}
        title={text.confirmRestoreTitle}
        description={text.confirmRestore}
        confirmText={text.restoreRevision}
        cancelText={getLocaleTexts().common.cancel}
        onConfirm={() => {
          if (revisionToRestore !== null) return restore(revisionToRestore);
        }}
      />
    </div>
  );
}
