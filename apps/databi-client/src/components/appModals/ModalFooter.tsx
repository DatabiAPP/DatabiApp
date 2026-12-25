'use client';

import React from 'react';
import { DialogFooter } from '@/components/ui/dialog';
import { ActionButton } from '@/components/ui/action-button';

interface Props {
  primaryText: string;
  secondaryText?: string;
  onPrimary?: () => void;
  primaryType?: 'button' | 'submit';
  primaryForm?: string;
  onSecondary?: () => void;
  secondaryDisabled?: boolean;
  primaryIcon?: React.ReactNode;
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  primaryColor?: 'primary' | 'danger';
  secondaryColor?: 'primary' | 'danger';
  /** Contenido informativo opcional alineado a la izquierda del pie (ej: contador de selección). */
  leadingContent?: React.ReactNode;
  /** Botón adicional opcional, renderizado antes de Cancelar/Guardar (ej: "Actualizar tablas") */
  extraButton?: {
    text: string;
    onClick: () => void;
    disabled?: boolean;
    loading?: boolean;
  };
}

const ModalFooter = ({
  primaryText,
  secondaryText,
  onPrimary,
  primaryType = 'button',
  primaryForm,
  onSecondary,
  secondaryDisabled = false,
  primaryIcon,
  primaryDisabled = false,
  primaryLoading = false,
  primaryColor = 'primary',
  secondaryColor = 'danger',
  leadingContent,
  extraButton,
}: Props) => {
  return (
    <DialogFooter className="flex-row shrink-0 flex-wrap items-center justify-end gap-2 pt-4">
      {leadingContent && (
        <div className="mr-auto flex min-w-0 items-center">
          {leadingContent}
        </div>
      )}
      {extraButton && (
        <ActionButton
          variant="outline"
          color="primary"
          onClick={extraButton.onClick}
          disabled={extraButton.disabled}
          loading={extraButton.loading}
          type="button"
          className="sm:mr-auto"
        >
          {extraButton.text}
        </ActionButton>
      )}
      {secondaryText && onSecondary && (
        <ActionButton
          variant="outline"
          color={secondaryColor}
          onClick={onSecondary}
          disabled={secondaryDisabled}
          type="button"
        >
          {secondaryText}
        </ActionButton>
      )}
      <ActionButton
        type={primaryType}
        form={primaryForm}
        variant="primary"
        color={primaryColor}
        icon={primaryIcon}
        onClick={onPrimary}
        disabled={primaryDisabled}
        loading={primaryLoading}
        aria-busy={primaryLoading}
      >
        {primaryText}
      </ActionButton>
    </DialogFooter>
  );
};

export default ModalFooter;
