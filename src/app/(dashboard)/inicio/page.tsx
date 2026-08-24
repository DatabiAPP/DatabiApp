'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { RefreshCw, Table2, Database, Download, Upload } from 'lucide-react';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';

import { Separator } from '@/components/ui/separator';
import { DataPagination } from '@/components/dataPagination';
import { SearchInput } from '@/components/searchInput';
import { EmptyState } from '@/components/emptyState';
import { getLocaleTexts } from '@/i18n';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectSelectedCompanyId } from '@/store/authSlice';
import { fetchDataSources, selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { invalidateTableData, invalidateCache } from '@/store/tableViewerSlice';
import { useTableViewer } from '@/hooks/useTableViewer';
import { useExcelUploadValidation } from '@/hooks/useExcelUploadValidation';
import DataTable from '@/components/tableViewer/DataTable';
import TableSelector from '@/components/tableViewer/TableSelector';
import { SectionHeader } from '@/components/sectionHeader';
import { StatItem } from '@/components/statItem';
import { RowDetailModal } from '@/components/appModals/RowDetailModal';
import { getVirtualParamsByTable, uploadAllParamsExcel } from '@/api/virtualParamService';
import { getTableInfo, resolveOriginKey } from '@/config/visibleSchema';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';
import { downloadAllParamsTemplate } from '@/api/tableDataService';
import { toast } from 'sonner';
import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import type { TableColumn } from '@/types/tableViewer';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

// Página de visor de tablas: pagina de a 50 filas fijas contra el backend
const ITEMS_PER_PAGE = 50;

export default function DataViewerPage() {
  const dispatch = useAppDispatch();
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesLoading = useAppSelector((state) => state.dataSources.loading);
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const common = locale.common;

  const [selectedDbId, setSelectedDbId] = useState<string>('');
  const [selectedTableName, setSelectedTableName] = useState<string>('');
  const [searchInput, setSearchInput] = useState('');

  // Estado del modal de detalle de fila
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailRow, setDetailRow] = useState<Record<string, unknown> | null>(null);
  const [detailColumns, setDetailColumns] = useState<TableColumn[]>([]);
  const [detailVirtualParams, setDetailVirtualParams] = useState<VirtualParam[]>([]);
  // Ref para cargar virtualParams solo una vez por tabla seleccionada
  const vpLoadedForRef = useRef<string>('');

  // Estado para descarga/subida de plantilla de parámetros
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isUploadingExcel, setIsUploadingExcel] = useState(false);
  const { validateExcelFile } = useExcelUploadValidation();

  // Cargar fuentes de datos. No se hace early-return si aún no hay
  // selectedCompanyId: el thunk resuelve el companyId desde el store/localStorage,
  // igual que la página de parámetros, para que el fetch ocurra automáticamente.
  useEffect(() => {
    dispatch(fetchDataSources(selectedCompanyId ?? undefined));
  }, [dispatch, selectedCompanyId]);

  const selectedDb = useMemo(
    () => dataSources.find((ds) => ds.id === selectedDbId) ?? null,
    [dataSources, selectedDbId]
  );

  const availableTables = useMemo(() => {
    const tables = selectedDb?.tables ?? [];
    if (tables.length > 0) {
      return tables;
    }

    if (!selectedDb?.typeOfOrigin) {
      return [];
    }

    const origin = selectedDb.typeOfOrigin as TypeOfOriginEnum;
    const fallbackTables =
      (defaultTablesByExternalDb as Record<string, Array<{ table: string; alias?: string }>>)[
        String(origin)
      ] ?? [];

    return fallbackTables.map((table) => ({
      name: table.table,
      alias: table.alias,
      initiallySynced: true,
    }));
  }, [selectedDb]);

  const resolvedTableName = selectedTableName || availableTables[0]?.name || '';

  // Determinar si hay selección válida
  const canLoadData = Boolean(selectedDbId && resolvedTableName);

  // Hook del visor. Se llama incondicionalmente (reglas de hooks), pero se le
  // pasan strings vacíos hasta tener selección real para que sus guards internos
  // (`if (!externalDbId || !tableName) return`) eviten disparar fetch/schema.
  const viewerResult = useTableViewer({
    externalDbId: selectedDbId,
    tableName: resolvedTableName,
    sourceKey: selectedDb?.typeOfOrigin,
    limit: ITEMS_PER_PAGE,
  });

  // Handlers
  const handleDbChange = useCallback((dbId: string) => {
    setSelectedDbId(dbId);
    setSelectedTableName(''); // Reset tabla al cambiar BD
    setSearchInput('');
    vpLoadedForRef.current = '';
  }, []);

  const handleTableChange = useCallback((tableName: string) => {
    setSelectedTableName(tableName);
    setSearchInput('');
    vpLoadedForRef.current = '';
  }, []);

  const handleSearchChange = useCallback((query: string) => {
    setSearchInput(query);
  }, []);

  useEffect(() => {
    if (!selectedDbId || selectedTableName || availableTables.length === 0) return;

    setSelectedTableName(availableTables[0].name);
  }, [selectedDbId, selectedTableName, availableTables]);

  // Cargar VirtualParams UNA vez por tabla (no por fila), apenas se selecciona la tabla,
  // para que ya estén listos cuando el usuario abra el primer detalle de fila.
  useEffect(() => {
    if (!selectedDbId || !selectedTableName) return;

    const cacheKey = `${selectedDbId}:${selectedTableName}`;
    if (vpLoadedForRef.current === cacheKey) return;
    vpLoadedForRef.current = cacheKey;

    let cancelled = false;
    getVirtualParamsByTable(selectedDbId, selectedTableName)
      .then((vps) => {
        if (!cancelled) setDetailVirtualParams(vps);
      })
      .catch(() => {
        if (!cancelled) setDetailVirtualParams([]);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDbId, selectedTableName]);

  // Handler de detalle de fila: todos los campos del row (virtualParams ya están cargados por tabla).
  const handleRowDetail = useCallback(
    (row: Record<string, unknown>) => {
      setDetailRow(row);
      setDetailModalOpen(true);

      // Derivar columnas desde el índice estático (todos los campos del schema de la tabla)
      const origin = (selectedDb?.typeOfOrigin ?? -1) as TypeOfOriginEnum;
      const tableInfo = getTableInfo(origin, selectedTableName);
      const physicalCols: TableColumn[] = tableInfo
        ? Array.from(tableInfo.fieldsByName.values())
            .filter((f) => f.computed !== true)
            .map((f) => ({
              key: f.name,
              label: f.displayName,
              type: f.type,
            }))
        : [];
      const calculatedCols = viewerResult.columns.filter((col) => col.computed === true);
      const allCols: TableColumn[] = tableInfo
        ? [...physicalCols, ...calculatedCols]
        : viewerResult.columns.length > 0
          ? viewerResult.columns
          : Object.keys(row)
              .filter((k) => k !== '_id')
              .map((k) => ({ key: k, label: k, type: 'string' }));
      setDetailColumns(allCols);
    },
    [selectedDb, selectedTableName, viewerResult.columns]
  );

  // Clave única de la fila en detalle (según campo isKey del schema de la tabla)
  const detailRowKey = useMemo(() => {
    if (!detailRow || !viewerResult.keyField) return null;
    const value = detailRow[viewerResult.keyField];
    return value !== null && value !== undefined ? String(value) : null;
  }, [detailRow, viewerResult.keyField]);

  // El schema (y por lo tanto el campo isKey) aún no ha llegado del backend
  const rowKeyLoading = canLoadData && viewerResult.columns.length === 0;

  // Al guardar parámetros editados: refleja el cambio en la fila abierta (los VirtualParams
  // viven anidados bajo `row.virtualParams`) e invalida solo las filas cacheadas (no el
  // schema, para no perder el keyField/columnas).
  const handleParamsSaved = useCallback(
    (updatedValues: Record<string, unknown>) => {
      setDetailRow((prev) =>
        prev
          ? {
              ...prev,
              virtualParams: {
                ...(prev.virtualParams as Record<string, unknown> | undefined),
                ...updatedValues,
              },
            }
          : prev
      );
      dispatch(invalidateTableData({ dbId: selectedDbId, tableName: selectedTableName }));
      viewerResult.refresh();
    },
    [dispatch, selectedDbId, selectedTableName, viewerResult]
  );

  // Debounce búsqueda
  useEffect(() => {
    if (!canLoadData) return;

    const timer = setTimeout(() => {
      viewerResult.search(searchInput);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchInput, canLoadData]);

  // Refleja en la lista cacheada un VirtualParam actualizado (p. ej. categorías agregadas),
  // para que sobreviva a cerrar/reabrir el modal o cambiar de fila.
  const handleParameterUpdated = useCallback((parameter: VirtualParam) => {
    setDetailVirtualParams((prev) => prev.map((vp) => (vp.id === parameter.id ? parameter : vp)));
  }, []);

  const handleRefresh = useCallback(() => {
    if (canLoadData) {
      viewerResult.refresh();
    }
  }, [canLoadData, viewerResult]);

  // Determina si la tabla seleccionada tiene parámetros por defecto
  const tableHasDefaultParams = useMemo(() => {
    if (!selectedDb || !selectedTableName) return false;
    const origin = resolveOriginKey(selectedDb.typeOfOrigin);
    if (origin === undefined) return false;
    const tables = defaultTablesByExternalDb[origin] ?? [];
    const tableConfig = tables.find((t) => t.table === selectedTableName);
    return (tableConfig?.defaultParams?.length ?? 0) > 0;
  }, [selectedDb, selectedTableName]);

  const handleDownloadTemplate = useCallback(async () => {
    if (!selectedDbId || !selectedTableName) return;
    setIsDownloadingTemplate(true);
    try {
      await downloadAllParamsTemplate(selectedDbId, selectedTableName);
    } catch {
      toast.error(pageTexts.downloadError);
    } finally {
      setIsDownloadingTemplate(false);
    }
  }, [selectedDbId, selectedTableName, pageTexts.downloadError]);

  const handleUploadExcel = useCallback(
    async (file: File) => {
      if (!validateExcelFile(file)) return;
      const buffer = await file.arrayBuffer();
      setIsUploadingExcel(true);
      try {
        const result = await uploadAllParamsExcel(selectedDbId, selectedTableName, buffer);
        if (result.errors && result.errors.length > 0) {
          toast.warning(
            pageTexts.uploadPartialError.replace(
              '{params}',
              result.errors.map((e) => e.paramName).join(', ')
            )
          );
        } else {
          toast.success(pageTexts.uploadSuccess);
        }
        // El cache tiene TTL propio; invalidar para no mostrar datos desactualizados tras procesar el Excel.
        dispatch(invalidateCache({ dbId: selectedDbId, tableName: selectedTableName }));
        viewerResult.refresh();
      } catch {
        toast.error(pageTexts.uploadError);
      } finally {
        setIsUploadingExcel(false);
      }
    },
    [dispatch, selectedDbId, selectedTableName, validateExcelFile, viewerResult, pageTexts]
  );

  // Labels para selector
  const selectorLabels = useMemo(
    () => ({
      selectDb: pageTexts.selectDb,
      selectTable: pageTexts.selectTable,
      dbPlaceholder: pageTexts.dbPlaceholder,
      tablePlaceholder: pageTexts.tablePlaceholder,
      notSyncedTooltip: pageTexts.notSyncedTooltip,
      dbOrdinal: 1,
      tableOrdinal: 2,
    }),
    [pageTexts]
  );

  // Columnas visibles para el DataTable: solo las marcadas con visible === true en defaultTablesByExternalDb.
  // La mayoría de las tablas de @ikxvxn/databi-sharedtypes todavía no tienen curados sus campos
  // visibles (solo Customer/Vendor/ItemInventory los tienen); si ninguna quedó marcada,
  // mostramos todas las columnas para no dejar la tabla vacía (solo con el ícono de detalle).
  const visibleColumns = useMemo(() => {
    if (!selectedDb || !selectedTableName) return viewerResult.columns;
    const origin = selectedDb.typeOfOrigin as TypeOfOriginEnum;
    const tableInfo = getTableInfo(origin, selectedTableName);
    if (!tableInfo) return viewerResult.columns;
    const curated = viewerResult.columns.filter(
      (col) => col.computed === true || tableInfo.fieldsByName.get(col.key)?.visible === true
    );
    return curated.length > 0 ? curated : viewerResult.columns;
  }, [viewerResult.columns, selectedDb, selectedTableName]);

  // Mostrar resultados
  const showingText = useMemo(() => {
    if (!canLoadData) return pageTexts.noSelection;
    if (viewerResult.totalItems === 0) return pageTexts.noData;
    return pageTexts.showingResults
      .replace('{count}', String(viewerResult.data.length))
      .replace('{total}', String(viewerResult.totalItems));
  }, [
    canLoadData,
    viewerResult.data.length,
    viewerResult.totalItems,
    pageTexts.showingResults,
    pageTexts.noSelection,
    pageTexts.noData,
  ]);

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 min-h-0">
      <SeccionTitleGroup title={pageTexts.title} description={pageTexts.description} />

      <Card className="flex flex-1 flex-col gap-4 p-4 min-h-0">
        <SectionHeader title={pageTexts.title} Icon={Database}>
          {canLoadData && (viewerResult.totalItems > 0 || viewerResult.lastSync) && (
            <div className="flex flex-row gap-6">
              {viewerResult.totalItems > 0 && (
                <StatItem icon={Table2}>{viewerResult.totalItems}</StatItem>
              )}

              {viewerResult.lastSync && (
                <StatItem icon={RefreshCw} dateTime={String(viewerResult.lastSync)}>
                  {new Date(viewerResult.lastSync).toLocaleDateString()}
                </StatItem>
              )}
            </div>
          )}
        </SectionHeader>

        <TableSelector
          dataSources={dataSources}
          selectedDbId={selectedDbId}
          selectedTableName={selectedTableName}
          onDbChange={handleDbChange}
          onTableChange={handleTableChange}
          labels={selectorLabels}
          disabled={dataSourcesLoading}
        />

        <Separator />

        {canLoadData && (
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <SearchInput
                value={searchInput}
                onChange={handleSearchChange}
                placeholder={pageTexts.searchPlaceholder}
                ariaLabel={pageTexts.searchPlaceholder}
                clearAriaLabel={common.ariaLabels.clearSearch}
              />
            </div>
            <div
              className="flex items-center justify-center size-10 border rounded-md bg-background"
              role="status"
            >
              <RefreshCw
                className={`size-4 ${viewerResult.loading ? 'animate-spin text-primary' : 'text-muted-foreground'}`}
              />
            </div>
            {canLoadData && tableHasDefaultParams && (
              <>
                <button
                  onClick={handleDownloadTemplate}
                  disabled={isDownloadingTemplate || isUploadingExcel}
                  className="flex items-center gap-2 px-3 h-10 text-sm border rounded-md bg-background hover:bg-muted transition-colors disabled:opacity-50"
                  title={pageTexts.downloadTemplate}
                >
                  <Download className="size-4" />
                </button>
                <label
                  className={`flex items-center gap-2 px-3 h-10 text-sm border rounded-md bg-background hover:bg-muted transition-colors cursor-pointer ${isUploadingExcel || isDownloadingTemplate ? 'opacity-50 pointer-events-none' : ''}`}
                  title={pageTexts.uploadExcel}
                >
                  <Upload className="size-4" />
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUploadExcel(file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </>
            )}
          </div>
        )}

        {canLoadData ? (
          <div className="flex flex-1 flex-col min-h-0">
            <div
              className={`flex-1 min-h-0 border rounded-lg overflow-auto transition-opacity duration-300 ${
                viewerResult.loading ? 'opacity-60' : 'opacity-100'
              }`}
            >
              <DataTable
                columns={visibleColumns}
                data={viewerResult.data}
                loading={viewerResult.loading}
                emptyText={pageTexts.noData}
                loadingText={pageTexts.loadingText}
                errorText={
                  viewerResult.error
                    ? `${pageTexts.errors.loadError}: ${viewerResult.error}`
                    : undefined
                }
                boolLabels={{ true: pageTexts.boolTrue, false: pageTexts.boolFalse }}
                skeletonRows={ITEMS_PER_PAGE}
                onRowDetail={handleRowDetail}
                rowDetailTooltip={pageTexts.rowDetailTooltip}
              />
            </div>

            <div className="mt-4">
              <Separator />
              <DataPagination
                currentPage={viewerResult.page}
                totalPages={Math.max(1, viewerResult.totalPages)}
                onPageChange={viewerResult.goToPage}
                ariaLabel={pageTexts.pagination.ariaLabel}
                previousText={common.previous}
                nextText={common.next}
                goToPageText={common.ariaLabels.goToPage}
                disabled={viewerResult.loading || viewerResult.totalPages <= 1}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center border rounded-lg min-h-[400px]">
            <EmptyState icon={<Database />} text={pageTexts.noSelection} />
          </div>
        )}
      </Card>

      {/* Modal de detalle de fila */}
      {detailRow && (
        <RowDetailModal
          open={detailModalOpen}
          onOpenChange={setDetailModalOpen}
          row={detailRow}
          columns={detailColumns}
          virtualParams={detailVirtualParams}
          externalDbId={selectedDbId}
          tableName={selectedTableName}
          sourceKey={selectedDb?.typeOfOrigin}
          rowKey={detailRowKey}
          rowKeyLoading={rowKeyLoading}
          onSaved={handleParamsSaved}
          onParameterUpdated={handleParameterUpdated}
        />
      )}
    </div>
  );
}
