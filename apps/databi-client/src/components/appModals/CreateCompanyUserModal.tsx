'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Building2, Info, UserPlus } from 'lucide-react';
import { ApiError } from '@/api/apiClient';
import { createCompanyUser, getCompanyRolesCached, type HierarchicalAuthorizationRole } from '@/api/authorizationService';
import { getCompanies } from '@/api/companyService';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectCompanyNameById, upsertCompanies } from '@/store/authSlice';
import StandardModalContent from '@/components/appModals/StandardModalContent';
import ModalFooter from '@/components/appModals/ModalFooter';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getLocaleTexts } from '@/i18n';
import { getEntityId } from '@/lib/utils';

type Props = {
  companyId: string;
  title: string;
  preloadedRoles?: HierarchicalAuthorizationRole[] | null;
  onClose: () => void;
  onCreated: () => void;
};

function selectDefaultRoleKey(
  roles: HierarchicalAuthorizationRole[],
  currentKey: string
): string {
  if (roles.some(role => role.key === currentKey)) return currentKey;
  return (
    roles.find(role => role.key === 'analyst')?.key ??
    roles.find(role => role.key === 'employee')?.key ??
    roles[0]?.key ??
    ''
  );
}

export default function CreateCompanyUserModal({
  companyId,
  title,
  preloadedRoles,
  onClose,
  onCreated,
}: Props) {
  const { common, pages: { authorizationAdmin: text } } = getLocaleTexts();
  const dispatch = useAppDispatch();
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  const currentUserId = useAppSelector(state => state.auth.session?.user.id);
  const sessionKey = useAppSelector(state => state.auth.session?.expiresAt);
  const companyNameFromStore = useAppSelector(state => selectCompanyNameById(state, companyId));
  const roleScopeKey = currentUserId && sessionKey ? `${currentUserId}:${sessionKey}` : '';
  const formId = useId();
  const roleSelectId = useId();
  const nameInputId = useId();
  const emailInputId = useId();
  const initialSelectableRoles = preloadedRoles ?? null;
  const [form, setForm] = useState(() => ({
    email: '',
    name: '',
    roleKey: preloadedRoles ? selectDefaultRoleKey(preloadedRoles, '') : '',
  }));
  const [company, setCompany] = useState<{ id: string; name: string } | null>(null);
  const [companyError, setCompanyError] = useState(false);
  const [roles, setRoles] = useState<{ key: string; name: string }[] | null>(initialSelectableRoles);
  const [rolesError, setRolesError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const companyName = companyNameFromStore ?? (company?.id === companyId ? company.name : null);
  const availableRoles = roles ?? [];

  useEffect(() => {
    if (preloadedRoles && preloadedRoles.length > 0) {
      setRoles(preloadedRoles);
      setRolesError(false);
      setForm(current => ({
        ...current,
        roleKey: selectDefaultRoleKey(preloadedRoles, current.roleKey),
      }));
    } else if (roleScopeKey) {
      const controller = new AbortController();
      setRoles(null);
      setRolesError(false);
      getCompanyRolesCached(roleScopeKey, companyId, controller.signal)
        .then(result => {
          if (controller.signal.aborted) return;
          setRoles(result);
          setForm(current => ({
            ...current,
            roleKey: selectDefaultRoleKey(result, current.roleKey),
          }));
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRoles([]);
            setRolesError(true);
          }
        });
      return () => controller.abort();
    }
  }, [companyId, preloadedRoles, roleScopeKey]);

  useEffect(() => {
    setCompany(null);
    setCompanyError(false);
    if (companyNameFromStore) return;
    const controller = new AbortController();
    getCompanies([companyId], controller.signal)
      .then(companies => {
        if (controller.signal.aborted) return;
        const name = companies.find(item => getEntityId(item) === companyId)?.name?.trim();
        if (name) {
          setCompany({ id: companyId, name });
          dispatchRef.current(upsertCompanies([{ id: companyId, name }]));
        } else {
          setCompanyError(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCompanyError(true);
      });
    return () => controller.abort();
  }, [companyId, companyNameFromStore]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!companyName || saving) return;
    setError(null);
    setSaving(true);
    try {
      await createCompanyUser({ companyId, ...form });
    } catch (requestError: unknown) {
      setError(
        requestError instanceof ApiError
          ? requestError.status === 403 ? text.createCompanyUserDenied : requestError.message
          : text.saveError
      );
      setSaving(false);
      return;
    }
    onCreated();
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <StandardModalContent
        title={title}
        description={
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle">
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex shrink-0" aria-label={text.subtitleTargetCompanyTooltip}>
                  <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">{text.subtitleTargetCompanyTooltip}</TooltipContent>
            </Tooltip>
            <SkeletonTransition
              loading={!companyName && !companyError}
              skeleton={<Skeleton className="my-0.5 h-3 w-36" aria-hidden="true" />}
            >
              <span className="truncate">{companyName ?? text.accountCompany}</span>
            </SkeletonTransition>
          </span>
        }
        descriptionAction={
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-tooltip-info="true"
                aria-label={text.inviteEmailTooltip}
                className="inline-flex shrink-0 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Info className="size-4" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" align="end" className="max-w-xs whitespace-normal">
              {text.createCompanyUserDescription}
            </TooltipContent>
          </Tooltip>
        }
        icon={UserPlus}
        footer={
          <ModalFooter
            primaryText={common.create}
            primaryType="submit"
            primaryForm={formId}
            secondaryText={common.cancel}
            secondaryColor="danger"
            onSecondary={onClose}
            primaryDisabled={saving || !companyName || !form.roleKey || rolesError || availableRoles.length === 0}
            primaryLoading={saving}
            secondaryDisabled={saving}
          />
        }
      >
        <form id={formId} onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col gap-5">
          <div className="flex flex-col">
            <SubseccionTitleGroup ordinal={1} title={text.companyAndRoleStep} balancedSpacing />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex h-5 items-center gap-1.5">
                  <Label>{text.accountCompany}</Label>
                </div>
                {companyError ? (
                  <Alert variant="destructive" className="py-2">
                    <AlertDescription>{text.accountCompanyLoadError}</AlertDescription>
                  </Alert>
                ) : (
                  <SkeletonTransition
                    loading={!companyName}
                    skeleton={<Skeleton className="h-9 w-full" aria-hidden="true" />}
                  >
                    <div className="flex h-9 items-center rounded-md border bg-muted/40 px-3 text-sm font-normal">
                      <span className="truncate">{companyName ?? ''}</span>
                    </div>
                  </SkeletonTransition>
                )}
              </div>

              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex h-5 items-center gap-1.5">
                  <Label htmlFor={roleSelectId}>{text.initialRole}</Label>
                  {form.roleKey === 'analyst' ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          data-tooltip-info="true"
                          aria-label={text.initialRole}
                          className="inline-flex text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Info className="size-3.5" aria-hidden="true" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" align="start" className="max-w-xs whitespace-normal">
                        {text.analystRoleDescription}
                      </TooltipContent>
                    </Tooltip>
                  ) : null}
                </div>
                <SkeletonTransition
                  loading={roles === null}
                  skeleton={<Skeleton className="h-9 w-full" aria-hidden="true" />}
                >
                  <Select
                    value={form.roleKey}
                    onValueChange={value => setForm(current => ({ ...current, roleKey: value }))}
                    disabled={saving || rolesError || availableRoles.length === 0}
                  >
                    <SelectTrigger id={roleSelectId} aria-label={text.initialRole} className="h-9 w-full">
                      <SelectValue placeholder={text.selectRole} />
                    </SelectTrigger>
                    <SelectContent>
                      {availableRoles.map(role => (
                        <SelectItem key={role.key} value={role.key}>
                          {role.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SkeletonTransition>
              </div>
            </div>
          </div>

          <div className="flex flex-col border-t border-border pt-4">
            <SubseccionTitleGroup ordinal={2} title={text.userDataStep} balancedSpacing />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor={nameInputId}>{text.name}</Label>
                <Input
                  id={nameInputId}
                  placeholder={text.userNamePlaceholder}
                  required
                  maxLength={200}
                  autoComplete="name"
                  disabled={saving}
                  value={form.name}
                  onChange={event => setForm(current => ({ ...current, name: event.target.value }))}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor={emailInputId}>{text.email}</Label>
                <Input
                  id={emailInputId}
                  placeholder={text.userEmailPlaceholder}
                  required
                  type="email"
                  autoComplete="email"
                  disabled={saving}
                  value={form.email}
                  onChange={event => setForm(current => ({ ...current, email: event.target.value }))}
                />
              </div>
            </div>
          </div>

          {rolesError ? (
            <Alert variant="destructive">
              <AlertDescription>{text.rolesLoadError}</AlertDescription>
            </Alert>
          ) : null}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </form>
      </StandardModalContent>
    </Dialog>
  );
}
