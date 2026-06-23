import { type VirtualParam } from '@ikxvxn/databi-sharedtypes';

/** Modo del modal de parámetro */
export enum ParameterModalMode {
  Create = 'create',
  Edit = 'edit',
}

/** Props del modal principal de parámetros */
export interface ParameterModalProps {
  mode: ParameterModalMode;
  /** ID del parámetro — usado solo para polling en Edit mode */
  parameterId?: string;
  /** Datos ya cargados del parámetro (desde el store) — para prefill en Edit mode */
  parameterData?: VirtualParam;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}
