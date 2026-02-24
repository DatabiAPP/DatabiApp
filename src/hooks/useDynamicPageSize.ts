import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_PAGE_SIZE } from '@ikxvxn/databi-sharedtypes';

interface UseDynamicPageSizeOptions {
  rowHeight?: number;
  headerHeight?: number;
  minPageSize?: number;
  maxPageSize?: number;
  paddingBuffer?: number;
}

interface UseDynamicPageSizeResult {
  pageSize: number;
  containerRef: (node: HTMLDivElement | null) => void;
}

/**
 * Hook para calcular dinámicamente el tamaño de página basado en el espacio vertical disponible.
 *
 * Calcula UNA VEZ cuando el contenedor se monta y solo recalcula ante eventos
 * externos (window resize). No reacciona a cambios de contenido interno
 * para mantener un pageSize estable que no cause re-fetches.
 * Valores por defecto para tablas estándar en shadcn usando el layout típico del dashboard.
 */
export function useDynamicPageSize(
  options: UseDynamicPageSizeOptions = {}
): UseDynamicPageSizeResult {
  const {
    rowHeight = 37,
    headerHeight = 40,
    minPageSize = 0,
    maxPageSize = MAX_PAGE_SIZE,
    paddingBuffer = 10,
  } = options;

  const [pageSize, setPageSize] = useState(minPageSize);
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);

  const calculate = useCallback(() => {
    const node = nodeRef.current;
    if (!node) return;

    const h = node.clientHeight;
    if (h < 50) return; // Este valor permite evitar cálculos erróneos en contenedores colapsados o no visibles

    const available = h - headerHeight - paddingBuffer;
    const size = Math.max(minPageSize, Math.min(maxPageSize, Math.floor(available / rowHeight)));

    setPageSize((prev) => (prev !== size ? size : prev));
    initializedRef.current = true;
  }, [rowHeight, headerHeight, minPageSize, maxPageSize, paddingBuffer]);

  // Callback ref: calcula al montar, NO observa cambios de contenido
  const containerRef = useCallback(
    (node: HTMLDivElement | null) => {
      nodeRef.current = node;

      if (!node) {
        initializedRef.current = false;
        return;
      }

      // Calcular una vez después de que el layout se estabilice
      requestAnimationFrame(calculate);
    },
    [calculate]
  );

  // Recalcular solo ante window resize
  useEffect(() => {
    const handleResize = () => {
      if (nodeRef.current) {
        calculate();
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [calculate]);

  return { pageSize, containerRef };
}
