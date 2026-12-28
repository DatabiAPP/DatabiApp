'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Building2, KeyRound, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import type { AccountOverviewResponse } from '@ikxvxn/databi-sharedtypes';
import { checkPassword, passwordStrength } from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import { changePassword, getAccountOverview, updateAccountName } from '@/api/authService';
import { Button } from '@/components/ui/button';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { Input } from '@/components/ui/input';
import PasswordStrengthMeter from '@/components/login/PasswordStrengthMeter';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { clearSession, selectCurrentCompanyId, selectSession, setSession } from '@/store/authSlice';
import { clearStoredCurrentCompanyId } from '@/lib/utils';

export default function AccountPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.account;
  const dispatch = useAppDispatch();
  const currentCompanyId = useAppSelector(selectCurrentCompanyId);
  const session = useAppSelector(selectSession);
  const [overview, setOverview] = useState<AccountOverviewResponse | null>(null);
  const [activeSection, setActiveSection] = useState<'general' | 'security'>('general');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getAccountOverview(controller.signal)
      .then(result => {
        if (!controller.signal.aborted) {
          setOverview(result);
          setName(result.user.name);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof ApiError ? error.message : text.loadingError);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [text.loadingError]);

  const passwordContext = useMemo(
    () => ({
      email: overview?.user.email,
      names: overview?.user.name ? [overview.user.name] : [],
    }),
    [overview?.user.email, overview?.user.name]
  );
  const passwordCheck = useMemo(
    () => checkPassword(newPassword, passwordContext),
    [newPassword, passwordContext]
  );
  const strength = useMemo(
    () => passwordStrength(newPassword, passwordContext),
    [newPassword, passwordContext]
  );
  const passwordMismatch =
    confirmPassword && newPassword !== confirmPassword ? text.passwordMismatch : null;
  const canSubmitPassword =
    !savingPassword &&
    currentPassword.length > 0 &&
    passwordCheck.ok &&
    confirmPassword.length > 0 &&
    !passwordMismatch;

  const submitNameChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const updatedName = name.trim();
    if (savingName) return;
    setNameError(null);
    if (!updatedName) {
      setNameError(text.nameRequired);
      return;
    }
    if (updatedName.length > 200) {
      setNameError(text.nameTooLong);
      return;
    }
    setSavingName(true);
    try {
      const updated = await updateAccountName(updatedName);
      setOverview(updated);
      setName(updated.user.name);
      toast.success(text.nameUpdated);
      if (session) {
        dispatch(setSession({
          ...session,
          user: { ...session.user, name: updated.user.name },
        }));
      }
    } catch (error: unknown) {
      setNameError(error instanceof ApiError ? error.message : text.nameUpdateError);
    } finally {
      setSavingName(false);
    }
  };

  const submitPasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError(text.currentPasswordRequired);
      return;
    }
    if (!newPassword) {
      setPasswordError(text.newPasswordRequired);
      return;
    }
    if (!passwordCheck.ok) {
      setPasswordError(text.passwordWeak);
      return;
    }
    if (!confirmPassword) {
      setPasswordError(text.confirmPasswordRequired);
      return;
    }
    if (passwordMismatch) {
      setPasswordError(text.passwordMismatch);
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword });
      toast.success(text.passwordChanged);
      dispatch(clearSession());
      clearStoredCurrentCompanyId();
      window.location.assign('/login');
    } catch (error: unknown) {
      setPasswordError(error instanceof ApiError ? error.message : text.passwordChangeError);
    } finally {
      setSavingPassword(false);
    }
  };

  if (loadError || (!loading && !overview)) {
    return (
      <div className="flex flex-1 flex-col gap-6 p-4">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
          <SeccionTitleGroup title={text.title} description={text.description} Icon={UserRound} />
          <p role="alert" className="text-sm text-destructive">{loadError ?? text.loadingError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <SeccionTitleGroup title={text.title} description={text.description} Icon={UserRound} />
        <div role="group" aria-label={text.accountSections} className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={activeSection === 'general' ? 'default' : 'outline'}
            aria-pressed={activeSection === 'general'}
            disabled={loading}
            onClick={() => setActiveSection('general')}
          >
            <UserRound className="size-4" aria-hidden="true" />
            {text.generalInformation}
          </Button>
          <Button
            type="button"
            variant={activeSection === 'security' ? 'default' : 'outline'}
            aria-pressed={activeSection === 'security'}
            disabled={loading}
            onClick={() => setActiveSection('security')}
          >
            <KeyRound className="size-4" aria-hidden="true" />
            {text.security}
          </Button>
        </div>
        {activeSection === 'general' ? (
          <div className="grid w-full content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{text.accountInfo}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-muted-foreground">{text.name}</dt>
                  <dd>
                    <SkeletonTransition
                      loading={loading}
                      skeleton={<Skeleton className="mt-1 h-9 w-full" aria-hidden="true" />}
                    >
                      <form noValidate className="grid gap-2" onSubmit={event => void submitNameChange(event)}>
                        <label className="sr-only" htmlFor="account-name">{text.name}</label>
                        <div className="flex flex-wrap gap-2">
                          <Input
                            id="account-name"
                            value={name}
                            onChange={event => setName(event.target.value)}
                            disabled={savingName}
                          />
                          <Button
                            type="submit"
                            variant="outline"
                            disabled={savingName || !overview || name.trim() === overview.user.name}
                            aria-busy={savingName}
                          >
                            {savingName ? <Spinner aria-hidden="true" /> : null}
                            {savingName ? text.saving : text.saveName}
                          </Button>
                        </div>
                        {nameError ? (
                          <DismissibleNotice
                            variant="error"
                            closeLabel={locale.common.close}
                            onDismiss={() => setNameError(null)}
                          >
                            {nameError}
                          </DismissibleNotice>
                        ) : null}
                      </form>
                    </SkeletonTransition>
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">{text.email}</dt>
                  <dd className="break-all font-medium">
                    <SkeletonTransition
                      loading={loading}
                      skeleton={<Skeleton className="mt-1 h-5 w-48" aria-hidden="true" />}
                    >
                      {overview?.user.email}
                    </SkeletonTransition>
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">{text.emailStatus}</dt>
                  <dd className="font-medium">
                    <SkeletonTransition
                      loading={loading}
                      skeleton={<Skeleton className="mt-1 h-5 w-32" aria-hidden="true" />}
                    >
                      {overview?.user.emailVerified ? text.emailVerified : text.emailUnverified}
                    </SkeletonTransition>
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">{text.loginMethod}</dt>
                  <dd className="font-medium">
                    <SkeletonTransition
                      loading={loading}
                      skeleton={<Skeleton className="mt-1 h-5 w-36" aria-hidden="true" />}
                    >
                      {overview?.user.provider === 'google' ? text.googleProvider : text.localProvider}
                    </SkeletonTransition>
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="size-4" aria-hidden="true" />
                {text.companiesAndRoles}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <SkeletonTransition
                loading={loading}
                skeleton={<Skeleton className="h-14 w-full" aria-hidden="true" />}
              >
                {overview && overview.memberships.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{text.noCompanies}</p>
                ) : (
                  <ul className="grid gap-3">
                    {overview?.memberships.map(membership => (
                      <li
                        key={membership.companyId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                      >
                        <div className="min-w-0">
                          <p className="break-words font-medium">{membership.companyName}</p>
                          {membership.companyId === currentCompanyId ? (
                            <span className="text-xs text-muted-foreground">{text.activeCompany}</span>
                          ) : null}
                        </div>
                        <span className="inline-flex rounded-full border bg-muted/50 px-2.5 py-1 text-xs font-medium">
                          {membership.roleName}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </SkeletonTransition>
            </CardContent>
          </Card>

          {overview?.isOrganizationOwner ? (
            <Card className="databi-reveal">
              <CardContent className="flex flex-wrap items-center gap-2 pt-6">
                <span className="inline-flex rounded-full border bg-muted/50 px-2.5 py-1 text-xs font-medium">
                  {text.organizationOwner}
                </span>
              </CardContent>
            </Card>
          ) : null}
          </div>
        ) : (
        <Card className="h-fit w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-4" aria-hidden="true" />
              {text.changePassword}
            </CardTitle>
            <CardDescription>{text.changePasswordDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            {overview?.user.hasPassword ? (
              <form noValidate className="grid gap-4" onSubmit={event => void submitPasswordChange(event)}>
                <label className="grid gap-2 text-sm font-medium">
                  {text.currentPassword}
                  <Input
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={event => {
                      setCurrentPassword(event.target.value);
                      setPasswordError(null);
                    }}
                    disabled={savingPassword}
                  />
                </label>
                <div className="grid gap-2 text-sm font-medium">
                  <label htmlFor="account-new-password">{text.newPassword}</label>
                  <Input
                    id="account-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={event => {
                      setNewPassword(event.target.value);
                      setPasswordError(null);
                    }}
                    disabled={savingPassword}
                    aria-describedby="account-password-strength"
                  />
                  <div id="account-password-strength">
                    <PasswordStrengthMeter
                      password={newPassword}
                      check={passwordCheck}
                      strength={strength}
                      tone="light"
                    />
                  </div>
                </div>
                <label className="grid gap-2 text-sm font-medium">
                  {text.confirmPassword}
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={event => {
                      setConfirmPassword(event.target.value);
                      setPasswordError(null);
                    }}
                    disabled={savingPassword}
                  />
                </label>
                {passwordMismatch ? (
                  <p role="alert" className="text-sm text-destructive">{passwordMismatch}</p>
                ) : null}
                {passwordError ? (
                  <DismissibleNotice
                    variant="error"
                    closeLabel={locale.common.close}
                    onDismiss={() => setPasswordError(null)}
                  >
                    {passwordError}
                  </DismissibleNotice>
                ) : null}
                <Button type="submit" disabled={!canSubmitPassword} aria-busy={savingPassword}>
                  {savingPassword ? <Spinner aria-hidden="true" /> : null}
                  {savingPassword ? text.saving : text.updatePassword}
                </Button>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">{text.passwordNotConfigured}</p>
            )}
          </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
