'use client';

import { useState, type FormEvent } from 'react';
import type { CompanySummary } from '@ikxvxn/databi-sharedtypes';
import { Building2 } from 'lucide-react';
import { ApiError } from '@/api/apiClient';
import { addCompany } from '@/api/companyService';
import { useAppSelector } from '@/hooks/useStore';
import { selectCurrentCompanyId } from '@/store/authSlice';
import ModalFooter from '@/components/appModals/ModalFooter';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getLocaleTexts } from '@/i18n';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import CompanyBusinessProfileFields, {
  EMPTY_COMPANY_BUSINESS_PROFILE,
  toCompanyBusinessProfileInput,
  validateCompanyBusinessProfile,
  type CompanyBusinessProfileFieldErrors,
  type CompanyBusinessProfileValues,
} from './CompanyBusinessProfileFields';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (company: CompanySummary) => Promise<void> | void;
}

export default function CreateCompanyDialog({ open, onOpenChange, onCreated }: Props) {
  const locale = getLocaleTexts();
  const text = locale.pages.companyManagement;
  const activeCompanyId = useAppSelector(selectCurrentCompanyId);
  const [business, setBusiness] = useState<CompanyBusinessProfileValues>(EMPTY_COMPANY_BUSINESS_PROFILE);
  const [fieldErrors, setFieldErrors] = useState<CompanyBusinessProfileFieldErrors>({});
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleBusinessChange = (next: CompanyBusinessProfileValues) => {
    setBusiness(next);
    setError(null);
    if (validationAttempted) {
      setFieldErrors(validateCompanyBusinessProfile(next, text));
    }
  };

  const handleFieldBlur = (field: keyof CompanyBusinessProfileValues) => {
    if (!business[field].trim() && !validationAttempted) return;
    const errors = validateCompanyBusinessProfile(business, text);
    setFieldErrors(prev => ({ ...prev, [field]: errors[field] }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (saving) return;
    setValidationAttempted(true);
    const form = event.currentTarget;
    const errors = validateCompanyBusinessProfile(business, text);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      requestAnimationFrame(() => {
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }

    const businessProfile = toCompanyBusinessProfileInput(business);
    if (!businessProfile) {
      setFieldErrors(validateCompanyBusinessProfile(business, text));
      return;
    }

    setSaving(true);
    try {
      const company = await addCompany({
        name: businessProfile.name,
        business: businessProfile,
        ...(activeCompanyId ? { activeCompanyId } : {}),
      });
      await onCreated(company);
      setBusiness(EMPTY_COMPANY_BUSINESS_PROFILE);
      setFieldErrors({});
      setValidationAttempted(false);
      onOpenChange(false);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : requestError instanceof Error
            ? requestError.message
            : text.createError
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={next => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="general-modal-container flex min-h-[60vh] max-h-[90vh] w-[95vw] flex-col overflow-hidden sm:w-full sm:max-w-4xl">
        <DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">
          <DialogTitle className="sr-only">{text.createCompanyTitle}</DialogTitle>
          <DialogDescription className="sr-only">{text.createCompanyDescription}</DialogDescription>
          <SeccionTitleGroup
            title={text.createCompanyTitle}
            Icon={Building2}
            description={text.createCompanyDescription}
          />
        </DialogHeader>
        <form noValidate className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden" onSubmit={event => void submit(event)}>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden overscroll-contain px-1 pb-1">
            <section className="grid flex-1 content-start gap-4 rounded-lg border p-4">
              <CompanyBusinessProfileFields
                value={business}
                onChange={handleBusinessChange}
                onFieldBlur={handleFieldBlur}
                errors={fieldErrors}
                disabled={saving}
              />
            </section>
            {error ? (
              <DismissibleNotice
                variant="error"
                closeLabel={locale.common.close}
                onDismiss={() => setError(null)}
              >
                {error}
              </DismissibleNotice>
            ) : null}
          </div>
          <ModalFooter
            primaryType="submit"
            primaryText={saving ? text.creatingCompany : text.createAction}
            secondaryText={locale.common.cancel}
            onSecondary={() => onOpenChange(false)}
            secondaryDisabled={saving}
            primaryDisabled={saving}
            primaryLoading={saving}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
