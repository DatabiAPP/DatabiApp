import { type ReactNode, isValidElement, cloneElement, type ReactElement } from 'react';

interface CenteredMessageProps {
  text: string;
  icon?: ReactNode;
}

/**
 * CenteredMessage para mostrar mensajes centrados con ícono opcional.
 * Muestra un ícono (opcional) con animación y un mensaje.
 * Si no se proporciona ícono, solo muestra el texto.
 */
export function CenteredMessage({ text, icon }: CenteredMessageProps) {
  const hasOwnClasses =
    isValidElement(icon) &&
    typeof icon.props === 'object' &&
    icon.props !== null &&
    'className' in icon.props &&
    Boolean(icon.props.className);

  return (
    <div className="flex flex-col items-center justify-center min-h-full gap-3">
      {icon && (
        <>
          {isValidElement(icon) && !hasOwnClasses ? (
            cloneElement(icon as ReactElement<{ className?: string; 'aria-hidden'?: boolean }>, {
              className: 'w-8 h-8 text-white fade-in',
              'aria-hidden': true,
            })
          ) : (
            <div className="mb-2" aria-hidden="true">
              {icon}
            </div>
          )}
        </>
      )}
      <p className="text-sm text-white text-center">{text}</p>
    </div>
  );
}
