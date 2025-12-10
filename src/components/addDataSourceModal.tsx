'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { DataSourceStatus } from '@ikxvxn/databi-sharedtypes';
import { Check, X, Trash2, ArrowRightLeft } from 'lucide-react';

interface AddDataSourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function AddDataSourceModal({ open, onOpenChange }: AddDataSourceModalProps) {
  const locale = getLocaleTexts();
  const common = locale.common;
  const pageDataSources = locale.pages.dataSources;
  const statusConfig = getStatusConfig(pageDataSources.status);

  const [connectionStatus, setConnectionStatus] = useState<DataSourceStatus>('inactive');
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [connectionName, setConnectionName] = useState('');
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedTableForMapping, setSelectedTableForMapping] = useState('');
  const [tableMappings, setTableMappings] = useState<
    Record<string, { originalField: string; alias: string }[]>
  >({});
  const [syncType, setSyncType] = useState('manual');
  const [syncFrequency, setSyncFrequency] = useState('daily');
  const [syncTime, setSyncTime] = useState('02:00');

  // Obtener mapeos de la tabla seleccionada
  const fieldMappings = selectedTableForMapping ? tableMappings[selectedTableForMapping] || [] : [];

  const providers = [
    { key: 'quickbooks', label: 'QuickBooks' },
    { key: 'netsuite', label: 'NetSuite' },
    { key: 'sap', label: 'SAP Business One' },
  ];

  const databases = [
    { key: 'ventas', label: 'Ventas' },
    { key: 'compras', label: 'Compras' },
    { key: 'inventarios', label: 'Inventarios' },
  ];

  const tables = [
    { key: 'clientes', label: 'Clientes' },
    { key: 'productos', label: 'Productos' },
    { key: 'facturas', label: 'Facturas' },
    { key: 'reportes', label: 'Reportes' },
  ];

  // Campos de ejemplo para cada tabla
  const sampleFields: Record<string, string[]> = {
    clientes: ['id', 'nombre', 'email', 'telefono', 'direccion'],
    productos: ['id', 'nombre', 'precio', 'stock', 'categoria'],
    facturas: ['id', 'numero', 'fecha', 'monto', 'cliente_id'],
    reportes: ['id', 'tipo', 'fecha', 'estado', 'usuario_id'],
  };

  const handleTableToggle = (tableKey: string) => {
    setSelectedTables((prev) =>
      prev.includes(tableKey) ? prev.filter((t) => t !== tableKey) : [...prev, tableKey]
    );
  };

  const handleSave = () => {
    console.log({
      connectionName,
      selectedProvider,
      selectedTables,
      tableMappings,
      syncType,
      syncFrequency,
      syncTime,
    });
    onOpenChange(false);
  };

  const handleAddFieldMapping = () => {
    if (!selectedTableForMapping) return;
    setTableMappings((prev) => ({
      ...prev,
      [selectedTableForMapping]: [
        ...(prev[selectedTableForMapping] || []),
        { originalField: '', alias: '' },
      ],
    }));
  };

  const handleRemoveFieldMapping = (index: number) => {
    if (!selectedTableForMapping) return;
    setTableMappings((prev) => ({
      ...prev,
      [selectedTableForMapping]: prev[selectedTableForMapping].filter((_, i) => i !== index),
    }));
  };

  const handleFieldMappingChange = (
    index: number,
    field: 'originalField' | 'alias',
    value: string
  ) => {
    if (!selectedTableForMapping) return;
    const updated = [...(tableMappings[selectedTableForMapping] || [])];
    updated[index][field] = value;
    setTableMappings((prev) => ({
      ...prev,
      [selectedTableForMapping]: updated,
    }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden w-[95vw] sm:w-full">
        <div className="w-full overflow-x-hidden">
          <DialogHeader>
            <DialogTitle className="sr-only">Integración de Bases de Datos Externas</DialogTitle>
            <SeccionTitleGroup
              title="Integración de Bases de Datos Externas"
              description="Vincula una conexión a una base de datos externa para sincronizar información automáticamente"
            />
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <Card className="flex flex-col gap-4 p-4 relative">
              <div
                className={`absolute top-4 right-4 w-6 h-6 rounded-full flex items-center justify-center ${statusConfig[connectionStatus].bgColor}`}
                role="status"
                title={statusConfig[connectionStatus].label}
                aria-label={`Estado: ${statusConfig[connectionStatus].label}`}
              >
                {(() => {
                  const StatusIcon = statusConfig[connectionStatus].icon;
                  return (
                    <StatusIcon
                      className={`h-3.5 w-3.5 ${statusConfig[connectionStatus].iconColor}`}
                      aria-hidden="true"
                    />
                  );
                })()}
              </div>

              <SubseccionTitleGroup
                title="Colección de Base de Datos"
                description="Configure la conexión a su base de datos externa"
                ordinal={1}
              />

              <div className="space-y-2">
                <Label className="text-sm font-medium">Fuente de Origen de Datos</Label>
                <Select value={selectedProvider} onValueChange={setSelectedProvider}>
                  <SelectTrigger className="h-9 !w-full">
                    <SelectValue placeholder="Seleccionar fuente..." />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((provider) => (
                      <SelectItem key={provider.key} value={provider.key}>
                        {provider.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">URL de Conexión</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="mongodb://usuario:contraseña@host:puerto/database"
                    value={connectionName}
                    onChange={(e) => setConnectionName(e.target.value)}
                    className="flex-1"
                  />
                  <Button variant="outline" className="whitespace-nowrap">
                    Conectar
                  </Button>
                </div>
              </div>
            </Card>

            <Card className="flex flex-col gap-4 p-4">
              <SubseccionTitleGroup
                title="Selección de Tablas a Cargar"
                description="Seleccione las tablas que desea sincronizar desde su base de datos"
                ordinal={2}
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {tables.map((table) => {
                  const isSelected = selectedTables.includes(table.key);
                  return (
                    <Button
                      key={table.key}
                      type="button"
                      variant="outline"
                      onClick={() => handleTableToggle(table.key)}
                      className={`justify-start gap-2 h-auto py-2 bg-white hover:bg-[#4e6181]/10 hover:border-[#4e6181]/30 font-normal text-sm ${
                        isSelected ? 'border-[#4e6181]' : ''
                      }`}
                    >
                      <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
                        <div
                          className={`w-3.5 h-3.5 rounded-full transition-all ${
                            isSelected
                              ? 'bg-[#4e6181] border-2 border-[#4e6181] scale-100'
                              : 'border-2 border-gray-300 bg-white scale-90'
                          }`}
                        />
                      </div>
                      <span className="text-left flex-1">{table.label}</span>
                    </Button>
                  );
                })}
              </div>
            </Card>

            <Card className="flex flex-col gap-4 p-4">
              <SubseccionTitleGroup
                title="Mapeo de Campos"
                description="Personalice los nombres de los campos según sus necesidades"
                ordinal={3}
              />

              <div className="space-y-2">
                <Label className="text-sm font-medium">Seleccionar Tabla</Label>
                <Select
                  value={selectedTableForMapping}
                  onValueChange={setSelectedTableForMapping}
                  disabled={selectedTables.length === 0}
                >
                  <SelectTrigger className="h-9 !w-full">
                    <SelectValue
                      placeholder={
                        selectedTables.length === 0
                          ? 'Primero seleccione tablas en la sección anterior'
                          : 'Seleccionar tabla...'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedTables.map((tableKey) => {
                      const table = tables.find((t) => t.key === tableKey);
                      return (
                        <SelectItem key={tableKey} value={tableKey}>
                          {table?.label}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              {selectedTableForMapping && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium">Mapeos de Campos</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddFieldMapping}
                      className="h-8 text-sm gap-2 font-normal"
                    >
                      <ArrowRightLeft className="h-4 w-4" />
                      Agregar
                    </Button>
                  </div>

                  {fieldMappings.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6 border rounded-md bg-muted/30">
                      No hay mapeos configurados. Haga clic en "Agregar Mapeo" para comenzar.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="hidden sm:grid grid-cols-[1fr_1fr_auto] gap-3 pb-2 border-b">
                        <Label className="text-sm font-normal">Campo Original</Label>
                        <Label className="text-sm font-normal">Alias</Label>
                        <div className="w-9"></div>
                      </div>

                      {fieldMappings.map((mapping, index) => (
                        <div
                          key={index}
                          className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start sm:items-center pb-3 sm:pb-0 border-b sm:border-b-0 last:border-b-0"
                        >
                          <div className="space-y-1 sm:space-y-0">
                            <div className="flex items-center justify-between sm:block">
                              <Label className="text-sm font-normal sm:hidden">
                                Campo Original
                              </Label>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveFieldMapping(index)}
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10 sm:hidden"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                            <Select
                              value={mapping.originalField}
                              onValueChange={(value) =>
                                handleFieldMappingChange(index, 'originalField', value)
                              }
                            >
                              <SelectTrigger className="h-9 !w-full">
                                <SelectValue placeholder="Seleccionar..." />
                              </SelectTrigger>
                              <SelectContent>
                                {sampleFields[selectedTableForMapping]?.map((field) => (
                                  <SelectItem key={field} value={field}>
                                    {field}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1 sm:space-y-0">
                            <Label className="text-sm font-normal sm:hidden">Alias</Label>
                            <Input
                              value={mapping.alias}
                              onChange={(e) =>
                                handleFieldMappingChange(index, 'alias', e.target.value)
                              }
                              placeholder="Nombre a mostrar..."
                              className="h-9"
                            />
                          </div>
                          <div className="flex sm:block justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveFieldMapping(index)}
                              className="hidden sm:flex h-9 w-9 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>

            <Card className="flex flex-col gap-4 p-4">
              <SubseccionTitleGroup
                title="Configuración de Sincronización"
                description="Defina cómo y cuándo se actualizarán los datos"
                ordinal={4}
              />

              <div className="space-y-2">
                <Label className="text-sm font-medium">Modo de Actualización</Label>
                <Select value={syncType} onValueChange={setSyncType}>
                  <SelectTrigger className="h-9 !w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Manual</SelectItem>
                    <SelectItem value="automatic">Automática</SelectItem>
                    <SelectItem value="inactive">Inactiva</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {syncType === 'automatic' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Periodicidad</Label>
                    <Select value={syncFrequency} onValueChange={setSyncFrequency}>
                      <SelectTrigger className="h-9 !w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Cada día</SelectItem>
                        <SelectItem value="weekly">Cada semana</SelectItem>
                        <SelectItem value="monthly">Cada mes</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Hora del día</Label>
                    <Input
                      type="time"
                      value={syncTime}
                      onChange={(e) => setSyncTime(e.target.value)}
                      className="h-9"
                    />
                  </div>
                </div>
              )}
            </Card>

            <Card className="flex flex-col gap-4 p-4">
              <SubseccionTitleGroup
                title="Log de Sincronización"
                description="Historial de sincronizaciones realizadas"
                ordinal={5}
              />
              <div className="border rounded-md p-6 bg-muted/30 min-h-[100px] flex items-center justify-center">
                <p className="text-sm text-muted-foreground">
                  No hay registros de sincronización aún
                </p>
              </div>
            </Card>
          </div>

          <DialogFooter className="gap-2 pt-4">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {common.cancel}
            </Button>
            <Button onClick={handleSave} className="btn-primary">
              {common.save}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export default AddDataSourceModal;
