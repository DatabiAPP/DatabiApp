'use client';

import { useCallback, useState } from 'react';
import { ScrollText } from 'lucide-react';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { useScopedQuery } from '@/hooks/useScopedQuery';
import { getLocaleTexts } from '@/i18n';
import { getLogRetention, updateLogRetention } from '@/api/logService';

type RetentionDraft = { detailDays: number; eventMonths: number };

export default function LogRetentionPage() {
  const permissions = useCompanyPermissions();
  const key = JSON.stringify([
    permissions.userId, permissions.companyId, permissions.status,
    permissions.hasPermission('log', 'read_retention'),
    permissions.hasPermission('log', 'configure_retention'),
  ]);
  return <LogRetentionContent key={key} permissions={permissions} />;
}

function LogRetentionContent({ permissions }: { permissions: ReturnType<typeof useCompanyPermissions> }) {
  const locale = getLocaleTexts();
  const text = locale.pages.logRetention;
  const { companyId, userId, status: permissionStatus, hasPermission } = permissions;
  const canRead = hasPermission('log', 'read_retention');
  const canConfigure = hasPermission('log', 'configure_retention');
  const key = companyId && canRead && permissionStatus === 'ready' ? JSON.stringify([userId, companyId]) : '';
  const load = useCallback(async (signal: AbortSignal) => {
    if (!companyId) throw new Error('Retention query requires a company');
    return getLogRetention(companyId, signal);
  }, [companyId]);
  const query = useScopedQuery({ key, scope: key, load });
  const settings = query.data;
  const [draftState, setDraftState] = useState<{ key: string; value: RetentionDraft } | null>(null);
  const draftKey = JSON.stringify([key, settings?.revision]);
  const draft = draftState?.key === draftKey ? draftState.value : settings;
  const setDraft = (value: RetentionDraft) => setDraftState({ key: draftKey, value });
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingReduction, setPendingReduction] = useState<{ detail: boolean; events: boolean } | null>(null);

  const persist = async () => {
    if (!companyId || !settings || !draft || !canConfigure) return false;
    setSaving(true);
    setSaveError(false);
    setSaved(false);
    try {
      const updated = await updateLogRetention({
        companyId,
        detailDays: draft.detailDays,
        eventMonths: draft.eventMonths,
        expectedRevision: settings.revision,
      });
      query.setData(updated);
      setDraftState(null);
      setPendingReduction(null);
      setSaved(true);
      return true;
    } catch {
      setSaveError(true);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!settings || !draft) return;
    const reduction = {
      detail: draft.detailDays < settings.detailDays,
      events: draft.eventMonths < settings.eventMonths,
    };
    if (reduction.detail || reduction.events) {
      setPendingReduction(reduction);
      setConfirmOpen(true);
      return;
    }
    await persist();
  };

  const confirmDescription = pendingReduction?.detail && pendingReduction.events
    ? `${text.detailReductionWarning} ${text.eventReductionWarning}`
    : pendingReduction?.detail
      ? text.detailReductionWarning
      : text.eventReductionWarning;

  const showFormChrome =
    permissionStatus === 'loading' ||
    (permissionStatus === 'ready' && Boolean(companyId) && canRead && query.status !== 'error');
  const inputsLoading = permissionStatus === 'loading' || !(settings && draft);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={text.title} description={text.description} Icon={ScrollText} />
      {permissionStatus === 'error' ? <p role="alert" className="text-sm text-destructive">{text.loadError}</p> : null}
      {permissionStatus === 'ready' && !companyId ? <p role="alert" className="text-sm text-destructive">{text.companyRequired}</p> : null}
      {permissionStatus === 'ready' && companyId && !canRead ? <p role="alert" className="text-sm text-destructive">{text.accessDenied}</p> : null}
      {query.status === 'error' && permissionStatus !== 'error' ? <p role="alert" className="text-sm text-destructive">{text.loadError}</p> : null}
      {showFormChrome ? (
        <Card className="relative flex min-h-0 w-full flex-1 flex-col gap-4 overflow-hidden p-4">
          <form className="flex min-h-0 flex-1 flex-col gap-5" onSubmit={event => { event.preventDefault(); void save(); }}>
            <p className="text-sm text-muted-foreground">{text.defaults}</p>
            <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="log-detail-days">{text.detailDays}</Label>
                <SkeletonTransition
                  loading={inputsLoading}
                  skeleton={<Skeleton className="h-9 w-full" aria-hidden="true" />}
                >
                  <input
                    id="log-detail-days"
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={draft?.detailDays ?? 1}
                    disabled={!canConfigure}
                    onChange={event => { if (draft) setDraft({ ...draft, detailDays: Number(event.target.value) }); }}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
                  />
                </SkeletonTransition>
                <p className="text-xs text-muted-foreground">1–365</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="log-event-months">{text.eventMonths}</Label>
                <SkeletonTransition
                  loading={inputsLoading}
                  skeleton={<Skeleton className="h-9 w-full" aria-hidden="true" />}
                >
                  <input
                    id="log-event-months"
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={draft?.eventMonths ?? 1}
                    disabled={!canConfigure}
                    onChange={event => { if (draft) setDraft({ ...draft, eventMonths: Number(event.target.value) }); }}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
                  />
                </SkeletonTransition>
                <p className="text-xs text-muted-foreground">1–24</p>
              </div>
            </div>
            {saveError ? <p role="alert" className="text-sm text-destructive">{text.saveError}</p> : null}
            {saved ? <p role="status" className="text-sm text-muted-foreground">{text.saved}</p> : null}
            {canConfigure && settings && draft ? (
              <div className="mt-auto flex justify-end border-t pt-4">
                <Button type="submit" disabled={saving || (settings.detailDays === draft.detailDays && settings.eventMonths === draft.eventMonths)}>
                  {saving ? text.saving : text.save}
                </Button>
              </div>
            ) : null}
          </form>
        </Card>
      ) : null}
      <ConfirmModal
        open={confirmOpen}
        onOpenChange={open => { setConfirmOpen(open); if (!open) setPendingReduction(null); }}
        intent={ConfirmModalIntent.Delete}
        title={pendingReduction?.events ? text.eventReductionTitle : text.detailReductionTitle}
        description={confirmDescription}
        confirmText={text.confirm}
        onConfirm={persist}
      />
    </div>
  );
}
