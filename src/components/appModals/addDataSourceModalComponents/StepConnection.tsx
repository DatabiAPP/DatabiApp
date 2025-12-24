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

interface Props {
  isActive?: boolean;
  selectedProvider?: number | undefined;
  setSelectedProvider: (v?: number) => void;
  originTypeMap: Map<number, string>;
  onConnectionStatusChange: (status: DataSourceStatusEnum) => void;
  connectionStatus: DataSourceStatusEnum;
  statusConfig: Record<DataSourceStatus, StatusConfig>;
}

const StepConnection = ({
  isActive = true,
  selectedProvider,
  setSelectedProvider,
  originTypeMap,
  onConnectionStatusChange,
  connectionStatus,
  statusConfig,
}: Props) => {
  const [connectionName, setConnectionName] = React.useState('');
  const [providerError, setProviderError] = React.useState<string | null>(null);
  const [urlError, setUrlError] = React.useState<string | null>(null);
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

    const { success, fieldErrors } = validate({ provider: selectedProvider, url: connectionName });
    if (!success) {
      setProviderError(fieldErrors.provider ?? null);
      setUrlError(fieldErrors.url ?? null);
      return;
    }

    await verify(connectionName, selectedProvider);
  };

  const statusKey = (DataSourceStatusEnum as any)[connectionStatus] as DataSourceStatus;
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
        <Label className="title-tertiary">{ui.providerLabel}</Label>
        <SelectOptions
          options={originTypeMap}
          value={selectedProvider}
          onChange={(n) => setSelectedProvider(n)}
          disabled={false}
          placeholder={ui.selectPlaceholder}
          className="!w-full cursor-pointer"
        />
        {providerError && (
          <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
            {providerError}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label className="title-tertiary">{ui.connectionTitle}</Label>
        <div className="flex gap-2">
          <Input
            placeholder={ui.connectionUrlPlaceholder}
            value={connectionName}
            onChange={(e) => setConnectionName(e.target.value)}
            className={`flex-1  ${
              connectionError || urlError
                ? 'border-[var(--color-error)] focus-visible:ring-[var(--color-error)]'
                : ''
            }`}
          />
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
        </div>
        {(urlError || connectionError) && (
          <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
            {urlError ?? connectionError}
          </p>
        )}
      </div>
    </StepWrapper>
  );
};

export default StepConnection;
