'use client';

import { useState, type FormEvent } from 'react';
import type { CompanySummary } from '@ikxvxn/databi-sharedtypes';
import { LoaderCircle } from 'lucide-react';
import { ApiError } from '@/api/apiClient';
import { addCompany } from '@/api/companyService';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getLocaleTexts } from '@/i18n';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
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

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (saving) return;
    setValidationAttempted(true);
    const errors = validateCompanyBusinessProfile(business, text);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const businessProfile = toCompanyBusinessProfileInput(business);
    if (!businessProfile) {
      setFieldErrors(validateCompanyBusinessProfile(business, text));
      return;
    }

    setSaving(true);
    try {
      const company = await addCompany({ name: businessProfile.name, business: businessProfile });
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
      <DialogContent className="general-modal-container max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{text.createCompanyTitle}</DialogTitle>
          <DialogDescription>{text.createCompanyDescription}</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={event => void submit(event)}>
          <section className="grid gap-3">
            <h3 className="text-sm font-semibold">{text.businessProfile}</h3>
            <CompanyBusinessProfileFields
              value={business}
              onChange={handleBusinessChange}
              errors={fieldErrors}
              disabled={saving}
            />
          </section>
          {error ? (
            <DismissibleNotice
              variant="error"
              closeLabel={text.closeNotice}
              onDismiss={() => setError(null)}
            >
              {error}
            </DismissibleNotice>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
              {locale.common.cancel}
            </Button>
            <Button type="submit" disabled={saving} aria-busy={saving}>
              {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              {saving ? text.creatingCompany : text.createCompany}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
