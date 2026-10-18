import { useCallback, useEffect, useState } from 'react';
import { MAX_PAGE_SIZE } from '@ikxvxn/databi-sharedtypes';

interface UseDynamicPageSizeOptions {
  rowHeight?: number;
  headerHeight?: number;
  minPageSize?: number;
  maxPageSize?: number;
  paddingBuffer?: number;
  observeContainerResize?: boolean;
  resizeDebounceMs?: number;
}

interface UseDynamicPageSizeResult {
  pageSize: number;
  containerRef: (node: HTMLDivElement | null) => void;
}

/**
 * Hook para calcular dinámicamente el tamaño de página basado en el espacio vertical disponible.
 *
 * Calcula al montar y al redimensionar la ventana. La observacion opcional del
 * contenedor permite ajustar skeletons sin cambiar los limites de las consultas.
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
    observeContainerResize = false,
    resizeDebounceMs = 0,
  } = options;

  const [pageSize, setPageSize] = useState(minPageSize);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);

  const calculate = useCallback(() => {
    if (!container) return;

    const h = container.clientHeight;
    if (h < 50) return; // Este valor permite evitar cálculos erróneos en contenedores colapsados o no visibles

    const available = h - headerHeight - paddingBuffer;
    const size = Math.max(minPageSize, Math.min(maxPageSize, Math.floor(available / rowHeight)));

    setPageSize((prev) => (prev !== size ? size : prev));
  }, [container, rowHeight, headerHeight, minPageSize, maxPageSize, paddingBuffer]);

  useEffect(() => {
    if (!container) return;
    const frame = requestAnimationFrame(calculate);
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const observer = observeContainerResize ? new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      if (resizeDebounceMs > 0) {
        resizeTimer = setTimeout(calculate, resizeDebounceMs);
      } else {
        calculate();
      }
    }) : null;
    observer?.observe(container);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(resizeTimer);
      observer?.disconnect();
    };
  }, [calculate, container, observeContainerResize, resizeDebounceMs]);

  // Recalcular solo ante window resize
  useEffect(() => {
    window.addEventListener('resize', calculate);
    return () => {
      window.removeEventListener('resize', calculate);
    };
  }, [calculate]);

  return { pageSize, containerRef: setContainer };
}
