'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  getAuthorizationPolicy,
  getPlatformCapabilities,
  restoreAuthorizationPolicy,
  updateAuthorizationPolicy,
} from '@/api/authorizationService';
import { ApiError } from '@/api/apiClient';
import { DataPagination } from '@/components/dataPagination';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/loading-state';
import { Spinner } from '@/components/ui/spinner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import { useAppSelector } from '@/hooks/useStore';
import { selectCurrentCompanyId } from '@/store/authSlice';
import { History, Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type {
  AuthorizationGrant,
  AuthorizationPolicyResponse,
  PlatformCapability,
} from '@ikxvxn/databi-sharedtypes';

const LOCKED_RESOURCES = new Set(['company_settings']);
const HISTORY_PAGE_SIZE = 5;
const PLATFORM_CAPABILITY_KEYS = [
  'users:manage',
  'policy:manage',
  'companies:create',
  'company_required_parameters:manage',
  'memberships:manage:any_company',
] satisfies readonly PlatformCapability[];

const grantKey = (grant: AuthorizationGrant) =>
  `${grant.roleKey}:${grant.resourceKey}:${grant.actionKey}`;

export default function MatrizDePermisosPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.authorizationAdmin;
  const accountText = locale.pages.account;
  const companyId = useAppSelector(selectCurrentCompanyId);
  const companyIdRef = useRef(companyId);
  companyIdRef.current = companyId;
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading');
  const [policy, setPolicy] = useState<AuthorizationPolicyResponse | null>(null);
  const [draft, setDraft] = useState<AuthorizationGrant[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingRoleKey, setEditingRoleKey] = useState<string | null>(null);
  const [viewingPlatformPermissions, setViewingPlatformPermissions] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [revisionToRestore, setRevisionToRestore] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setAccess('loading');
    setPolicy(null);
    setDraft([]);
    setEditingRoleKey(null);
    setViewingPlatformPermissions(false);
    setHistoryOpen(false);
    setRevisionToRestore(null);
    setError(null);
    if (!companyId) {
      setAccess('error');
      return () => controller.abort();
    }
    getPlatformCapabilities(controller.signal)
      .then(async ({ capabilities }) => {
        if (controller.signal.aborted) return;
        if (
          !capabilities.includes('policy:manage') ||
          !capabilities.includes('memberships:manage:any_company')
        ) {
          setAccess('denied');
          return;
        }
        const current = await getAuthorizationPolicy(companyId, controller.signal);
        if (controller.signal.aborted) return;
        setPolicy(current);
        setDraft(current.grants);
        setAccess('allowed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccess('error');
      });
    return () => controller.abort();
  }, [companyId]);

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
  const currentRole = policy?.roles.find(role => role.key === editingRoleKey);
  const platformRoleName = accountText.platformOwner;
  const platformCapabilityLabels: Record<PlatformCapability, string> = {
    'users:manage': accountText.manageUsers,
    'policy:manage': accountText.managePolicy,
    'companies:create': accountText.createCompanies,
    'company_required_parameters:manage': accountText.manageRequiredParameters,
    'memberships:manage:any_company': accountText.manageAnyMemberships,
  };
  const platformCapabilities = PLATFORM_CAPABILITY_KEYS.map(key => ({
    key,
    label: platformCapabilityLabels[key],
  }));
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
    if (LOCKED_RESOURCES.has(grant.resourceKey) || grant.roleKey !== editingRoleKey) return;
    setError(null);
    setDraft(current =>
      current.some(item => grantKey(item) === grantKey(grant))
        ? current.filter(item => grantKey(item) !== grantKey(grant))
        : [...current, grant]
    );
  };

  const openRoleEditor = (roleKey: string) => {
    if (!policy || saving) return;
    setDraft(policy.grants);
    setEditingRoleKey(roleKey);
    setViewingPlatformPermissions(false);
    setError(null);
  };

  const openPlatformPermissions = () => {
    if (saving) return;
    setEditingRoleKey(null);
    setViewingPlatformPermissions(true);
    setError(null);
  };

  const closeRoleEditor = () => {
    if (policy) setDraft(policy.grants);
    setEditingRoleKey(null);
    setViewingPlatformPermissions(false);
    setError(null);
  };

  const saveRolePermissions = async () => {
    if (!companyId || !policy || !editingRoleKey || !hasChanges || saving) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateAuthorizationPolicy({
        companyId,
        expectedRevision: policy.revision,
        grants: draft,
      });
      if (companyIdRef.current !== companyId) return;
      setPolicy(updated);
      setDraft(updated.grants);
      setHistoryPage(1);
      setEditingRoleKey(null);
      toast.success(text.matrixSaved);
    } catch (requestError: unknown) {
      if (companyIdRef.current !== companyId) return;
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
    if (!companyId || !policy) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await restoreAuthorizationPolicy(companyId, revision, policy.revision);
      if (companyIdRef.current !== companyId) return;
      setPolicy(updated);
      setDraft(updated.grants);
      setHistoryPage(1);
      toast.success(text.matrixSaved);
      setHistoryOpen(false);
    } catch (requestError: unknown) {
      if (companyIdRef.current !== companyId) return;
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

  if (access === 'loading') return <LoadingState label={text.loading} className="p-6" />;
  if (access === 'denied') return <p role="alert" className="p-6">{text.denied}</p>;
  if (!companyId) return <p role="alert" className="p-6">{text.companyRequired}</p>;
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
      <p className="rounded-md border bg-muted/50 p-3 text-sm text-muted-foreground">
        {text.matrixPlatformScope}
      </p>
      {error && !editingRoleKey && !historyOpen ? (
        <DismissibleNotice
          variant="error"
          closeLabel={locale.common.close}
          onDismiss={() => setError(null)}
        >
          {error}
        </DismissibleNotice>
      ) : null}
      {policy.roles.length > 0 ? (
        <section className="grid gap-3">
          <div>
            <h2 className="text-lg font-semibold">{text.companyRoleListTitle}</h2>
            <p className="text-sm text-muted-foreground">{text.companyRoleListDescription}</p>
          </div>
          <div className="overflow-x-auto rounded-md border bg-card">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="bg-muted">
                  <th className="border p-3 text-left">{text.roleColumn}</th>
                  <th className="border p-3 text-left">{text.roleScopeColumn}</th>
                  <th className="border p-3 text-center">{text.rolePermissionsColumn}</th>
                  <th className="border p-3 text-right">
                    <span className="sr-only">{text.userActions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="border p-3 text-left font-medium">
                    <div className="grid gap-1">
                      <span>{platformRoleName}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {text.platformRoleDescription}
                      </span>
                    </div>
                  </th>
                  <td className="border p-3">{text.platformRoleScope}</td>
                  <td className="border p-3 text-center">{platformCapabilities.length}</td>
                  <td className="border p-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={text.viewPermissionsFor(platformRoleName)}
                      disabled={saving}
                      onClick={openPlatformPermissions}
                    >
                      {text.viewPermissions}
                    </Button>
                  </td>
                </tr>
                {policy.roles.map(role => (
                  <tr key={role.key}>
                    <th scope="row" className="border p-3 text-left font-medium">
                      {role.name}
                    </th>
                    <td className="border p-3">{text.companyRoleScope}</td>
                    <td className="border p-3 text-center">
                      {policy.grants.filter(grant => grant.roleKey === role.key).length}
                    </td>
                    <td className="border p-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={text.editRolePermissionsFor(role.name)}
                        disabled={saving}
                        onClick={() => openRoleEditor(role.key)}
                      >
                        {text.editRolePermissions}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">{text.noRoles}</p>
      )}

      <Dialog
        open={editingRoleKey !== null || viewingPlatformPermissions}
        onOpenChange={open => {
          if (!open && !saving) closeRoleEditor();
        }}
      >
        <DialogContent className="general-modal-container max-h-[90vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>
              {viewingPlatformPermissions
                ? text.platformRolePermissionsTitle
                : currentRole
                ? text.editRolePermissionsTitle(currentRole.name)
                : text.editRolePermissions}
            </DialogTitle>
            {viewingPlatformPermissions ? (
              <DialogDescription>{text.platformRolePermissionsDescription}</DialogDescription>
            ) : currentRole ? (
              <DialogDescription>
                {text.editRolePermissionsDescription(currentRole.name)}
              </DialogDescription>
            ) : null}
          </DialogHeader>
          {error && !viewingPlatformPermissions ? (
            <DismissibleNotice
              variant="error"
              closeLabel={locale.common.close}
              onDismiss={() => setError(null)}
            >
              {error}
            </DismissibleNotice>
          ) : null}
          {viewingPlatformPermissions ? (
            <section className="grid gap-3">
              <h3 className="text-sm font-semibold">{text.platformCapabilitiesTitle}</h3>
              <ul className="grid gap-2">
                {platformCapabilities.map(capability => (
                  <li
                    key={capability.key}
                    className="rounded-md border bg-muted/30 px-3 py-2 text-sm"
                  >
                    {capability.label}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {currentRole ? (
            <div className="overflow-x-auto rounded-md border" aria-busy={saving}>
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr className="bg-muted">
                    <th className="border p-3 text-left">{text.resource}</th>
                    {actions.map(action => (
                      <th key={action} className="border p-3 text-center">
                        {text.actions[action]}
                      </th>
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
                        const locked = LOCKED_RESOURCES.has(entry.resourceKey);

                        return (
                          <td key={key} className="border p-3 text-center">
                            <label className="inline-flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={draftKeys.has(key)}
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
          ) : null}
          {viewingPlatformPermissions ? (
            <div className="flex justify-end">
              <Button type="button" onClick={closeRoleEditor}>
                {locale.common.close}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={closeRoleEditor}
              >
                {locale.common.cancel}
              </Button>
              <Button
                type="button"
                disabled={!hasChanges || saving || !currentRole}
                aria-busy={saving}
                onClick={() => void saveRolePermissions()}
              >
                {saving ? <Spinner aria-hidden="true" /> : null}
                {saving ? text.savingMatrix : text.saveRolePermissions}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={open => setHistoryOpen(open)}>
        <DialogContent className="general-modal-container max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{text.revisionHistory}</DialogTitle>
            <DialogDescription>{text.historyDescription}</DialogDescription>
          </DialogHeader>
          {error ? (
            <DismissibleNotice
              variant="error"
              closeLabel={locale.common.close}
              onDismiss={() => setError(null)}
            >
              {error}
            </DismissibleNotice>
          ) : null}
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
