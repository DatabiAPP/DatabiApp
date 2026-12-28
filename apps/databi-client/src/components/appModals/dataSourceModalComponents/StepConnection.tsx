'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { SelectOptions } from '@/components/SelectOptions';
import { SatelliteDish } from 'lucide-react';
import { ActionButton } from '@/components/ui/action-button';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { DataSourceStatusEnum, DataSourceStatus } from '@ikxvxn/databi-sharedtypes';
import type { StatusConfig } from '@/config/pagesSchema';
import { useConnectionVerify } from '@/hooks/useConnectionVerify';
import { getLocaleTexts } from '@/i18n';
import { buildConnectionValidator } from '@/app/validators/connectionValidation';
import { toEnumKey } from '@/lib/utils';
import SourceHomeCurrencyField from './SourceHomeCurrencyField';

interface Props {
  isActive?: boolean;
  readOnly?: boolean;
  selectedProvider?: number | undefined;
  setSelectedProvider: (v?: number) => void;
  originTypeMap: Map<number, string>;
  onConnectionStatusChange: (status: DataSourceStatusEnum) => void;
  connectionStatus: DataSourceStatusEnum;
  statusConfig: Record<DataSourceStatus, StatusConfig>;
  connectionUrl: string;
  onConnectionUrlChange: (url: string) => void;
  dataSourceName: string;
  onDataSourceNameChange: (name: string) => void;
  /** Error externo del nombre (para modo edit) */
  externalNameError?: string | null;
  sourceId?: string;
  canUpdateCurrency?: boolean;
}

const StepConnection = ({
  isActive = true,
  readOnly = false,
  selectedProvider,
  setSelectedProvider,
  originTypeMap,
  onConnectionStatusChange,
  connectionStatus,
  statusConfig,
  connectionUrl,
  onConnectionUrlChange,
  dataSourceName,
  onDataSourceNameChange,
  externalNameError,
  sourceId,
  canUpdateCurrency = false,
}: Props) => {
  const fieldId = React.useId();
  const [providerError, setProviderError] = React.useState<string | null>(null);
  const [urlError, setUrlError] = React.useState<string | null>(null);
  const [nameError, setNameError] = React.useState<string | null>(null);
  const {
    isChecking: isCheckingDbStatus,
    error: connectionError,
    verify,
  } = useConnectionVerify(onConnectionStatusChange);

  const locale = getLocaleTexts();
  const ui = locale.pages.dataSources.modal.ui;
  const statusLabels = locale.pages.dataSources.modal.statusLabels;

  const { validate } = React.useMemo(() => buildConnectionValidator(locale), [locale]);

  const handleVerify = async () => {
    setProviderError(null);
    setUrlError(null);
    setNameError(null);

    const { success, fieldErrors } = validate({
      provider: selectedProvider,
      url: connectionUrl,
      name: dataSourceName,
    });
    if (!success) {
      setProviderError(fieldErrors.provider ?? null);
      setUrlError(fieldErrors.url ?? null);
      setNameError(fieldErrors.name ?? null);
      return;
    }

    await verify(connectionUrl, selectedProvider);
  };

  const statusKey = (toEnumKey(DataSourceStatusEnum, connectionStatus) ??
    'unknown') as DataSourceStatus;
  const statusLabel = statusLabels?.[statusKey] ?? statusConfig[statusKey]?.label;

  return (
    <StepWrapper active={isActive} mt>
      <div className="absolute top-4 right-4">
        {isCheckingDbStatus ? (
          <div className="w-6 h-6 rounded-full flex items-center justify-center bg-[var(--color-unknown)] transition-colors duration-[750ms]">
            <Spinner className="h-4 w-4 text-white" />
          </div>
        ) : (
          <div
            className={`w-6 h-6 rounded-full ${
              connectionStatus === DataSourceStatusEnum.inactive
                ? 'bg-[var(--color-unknown)]'
                : statusConfig[statusKey]?.bgColor || 'bg-[var(--color-unknown)]'
            } transition-colors duration-[750ms]`}
            role="status"
            aria-label={statusLabel}
            title={connectionStatus === DataSourceStatusEnum.inactive ? undefined : statusLabel}
          />
        )}
      </div>

      <SubseccionTitleGroup
        title={ui.connectionTitle}
        description={ui.connectionDescription}
        ordinal={1}
      />

      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-provider`} className="title-tertiary">{ui.providerLabel}</Label>
        <SelectOptions
          id={`${fieldId}-provider`}
          options={originTypeMap}
          value={selectedProvider}
          onChange={(n) => setSelectedProvider(n)}
          disabled={readOnly}
          placeholder={ui.selectPlaceholder}
          className={`!w-full ${providerError ? 'border-error-hint' : ''}`}
        />
        {providerError && <p className="hint-error-text">{providerError}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-name`} className="title-tertiary">{ui.dataSourceNameLabel}</Label>
        <Input
          id={`${fieldId}-name`}
          placeholder={ui.dataSourceNamePlaceholder}
          value={dataSourceName}
          onChange={(e) => onDataSourceNameChange(e.target.value)}
          className={nameError || externalNameError ? 'border-error-hint' : ''}
          readOnly={readOnly}
          disabled={readOnly}
        />
        {(nameError || externalNameError) && (
          <p className="hint-error-text">{nameError ?? externalNameError}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-connection-url`} className="title-tertiary">{ui.connectionTitle}</Label>
        <div className="flex gap-2">
          <Input
            id={`${fieldId}-connection-url`}
            placeholder={ui.connectionUrlPlaceholder}
            value={connectionUrl}
            onChange={(e) => onConnectionUrlChange(e.target.value)}
            className={`flex-1 ${connectionError || urlError ? 'border-error-hint' : ''}`}
            readOnly={readOnly}
            disabled={readOnly}
          />
          {!readOnly && (
            <ActionButton
              variant="outline"
              color="primary"
              icon={<SatelliteDish />}
              loading={isCheckingDbStatus}
              onClick={handleVerify}
              type="button"
            >
              {ui.verifyButton}
            </ActionButton>
          )}
        </div>
        {(urlError || connectionError) && (
          <p className="hint-error-text">{urlError ?? connectionError}</p>
        )}
      </div>
      <SourceHomeCurrencyField key={sourceId ?? 'new'} sourceId={sourceId} canUpdate={canUpdateCurrency && !readOnly} />
    </StepWrapper>
  );
};

export default StepConnection;
