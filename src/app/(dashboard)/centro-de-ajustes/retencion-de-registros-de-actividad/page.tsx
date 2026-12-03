'use client';

import { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import type { LogRetentionSettings } from '@ikxvxn/databi-sharedtypes';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/loading-state';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { getLocaleTexts } from '@/i18n';
import { getLogRetention, updateLogRetention } from '@/api/logService';

type RetentionDraft = { detailDays: number; eventMonths: number };

export default function LogRetentionPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.logRetention;
  const { companyId, status: permissionStatus, hasPermission } = useCompanyPermissions();
  const canRead = hasPermission('log', 'read_retention');
  const canConfigure = hasPermission('log', 'configure_retention');
  const [settingsState, setSettingsState] = useState<{ key: string; settings: LogRetentionSettings } | null>(null);
  const [draft, setDraft] = useState<RetentionDraft | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingReduction, setPendingReduction] = useState<{ detail: boolean; events: boolean } | null>(null);
  const key = companyId && canRead ? companyId : '';
  const settings = settingsState?.key === key ? settingsState.settings : null;

  useEffect(() => {
    if (!companyId || permissionStatus !== 'ready' || !canRead) {
      setSettingsState(null);
      setDraft(null);
      return;
    }
    const controller = new AbortController();
    setLoadError(false);
    getLogRetention(companyId, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setSettingsState({ key: companyId, settings: result });
        setDraft({ detailDays: result.detailDays, eventMonths: result.eventMonths });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [canRead, companyId, permissionStatus]);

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
      setSettingsState({ key: companyId, settings: updated });
      setDraft({ detailDays: updated.detailDays, eventMonths: updated.eventMonths });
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

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={text.title} description={text.description} Icon={ScrollText} />
      {permissionStatus === 'loading' ? <LoadingState label={text.loading} /> : null}
      {permissionStatus === 'error' ? <p role="alert" className="text-sm text-destructive">{text.loadError}</p> : null}
      {permissionStatus === 'ready' && !companyId ? <p role="alert" className="text-sm text-destructive">{text.companyRequired}</p> : null}
      {permissionStatus === 'ready' && companyId && !canRead ? <p role="alert" className="text-sm text-destructive">{text.accessDenied}</p> : null}
      {loadError && permissionStatus !== 'error' ? <p role="alert" className="text-sm text-destructive">{text.loadError}</p> : null}
      {settings && draft ? (
        <form className="max-w-2xl space-y-5 rounded-md border p-4" onSubmit={event => { event.preventDefault(); void save(); }}>
          <p className="text-sm text-muted-foreground">{text.defaults}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="log-detail-days" className="text-sm font-medium">{text.detailDays}</label>
              <input
                id="log-detail-days"
                type="number"
                min={1}
                max={365}
                required
                value={draft.detailDays}
                disabled={!canConfigure}
                onChange={event => setDraft(current => current ? { ...current, detailDays: Number(event.target.value) } : current)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
              />
              <p className="text-xs text-muted-foreground">1–365</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="log-event-months" className="text-sm font-medium">{text.eventMonths}</label>
              <input
                id="log-event-months"
                type="number"
                min={1}
                max={24}
                required
                value={draft.eventMonths}
                disabled={!canConfigure}
                onChange={event => setDraft(current => current ? { ...current, eventMonths: Number(event.target.value) } : current)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
              />
              <p className="text-xs text-muted-foreground">1–24</p>
            </div>
          </div>
          {saveError ? <p role="alert" className="text-sm text-destructive">{text.saveError}</p> : null}
          {saved ? <p role="status" className="text-sm text-muted-foreground">{text.saved}</p> : null}
          {canConfigure ? (
            <Button type="submit" disabled={saving || (settings.detailDays === draft.detailDays && settings.eventMonths === draft.eventMonths)}>
              {saving ? text.saving : text.save}
            </Button>
          ) : null}
        </form>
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
