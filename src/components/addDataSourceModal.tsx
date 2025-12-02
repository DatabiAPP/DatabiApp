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
import { SeccionTitleGroup, SeccionSubtitleTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import { DataSourceStatus, getStatusConfig } from '@/config/pagesSchema';
import { Check } from 'lucide-react';

interface AddDataSourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddDataSourceModal({ open, onOpenChange }: AddDataSourceModalProps) {
  const locale = getLocaleTexts();
  const common = locale.common;
  const pageDataSources = locale.pages.dataSources;
  const statusConfig = getStatusConfig(pageDataSources.status);

  const [connectionStatus, setConnectionStatus] = useState<DataSourceStatus>('inactive');
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [connectionName, setConnectionName] = useState('');
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedDatabase, setSelectedDatabase] = useState('');
  const [syncType, setSyncType] = useState('automatic');
  const [syncTime, setSyncTime] = useState('02:00');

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

  const handleTableToggle = (tableKey: string) => {
    setSelectedTables((prev) =>
      prev.includes(tableKey) ? prev.filter((t) => t !== tableKey) : [...prev, tableKey]
    );
  };

  const handleSave = () => {
    console.log({
      connectionName,
      selectedProvider,
      selectedDatabase,
      selectedTables,
      syncType,
      syncTime,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="sr-only">Integración de Bases de Datos Externas</DialogTitle>
          <SeccionTitleGroup
            title="Integración de Bases de Datos Externas"
            description="Vincula una conexión a una base de datos externa para sincronizar información automáticamente"
          />
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {/* 1. Colección de Base de Datos */}
          <Card className="flex flex-col gap-3 p-4 relative">
            {/* Indicador de estado en esquina superior derecha */}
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

            <SeccionSubtitleTitleGroup title="Colección de Base de Datos" ordinal={1} />

            {/* Fuente de Origen de Datos */}
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">
                Fuente de Origen de Datos
              </label>
              <select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">Seleccionar fuente...</option>
                {providers.map((provider) => (
                  <option key={provider.key} value={provider.key}>
                    {provider.label}
                  </option>
                ))}
              </select>
            </div>

            {/* URL de Conexión */}
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">URL de Conexión</label>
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

          {/* 2. Selección de Tablas a Cargar */}
          <Card className="flex flex-col gap-3 p-4">
            <SeccionSubtitleTitleGroup title="Selección de Tablas a Cargar" ordinal={2} />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {tables.map((table) => {
                const isSelected = selectedTables.includes(table.key);
                return (
                  <Button
                    key={table.key}
                    type="button"
                    variant="outline"
                    onClick={() => handleTableToggle(table.key)}
                    className={`justify-start gap-2 h-auto py-2 bg-white hover:bg-[#4e6181]/10 hover:border-[#4e6181]/30 ${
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

          {/* 3. Busca de Campos */}
          <Card className="flex flex-col gap-3 p-4">
            <SeccionSubtitleTitleGroup title="Busca de Campos" ordinal={3} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">Proveedor</label>
                <select
                  value={selectedProvider}
                  onChange={(e) => setSelectedProvider(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Seleccionar...</option>
                  {providers.map((provider) => (
                    <option key={provider.key} value={provider.key}>
                      {provider.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">Base de datos</label>
                <select
                  value={selectedDatabase}
                  onChange={(e) => setSelectedDatabase(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Seleccionar...</option>
                  {databases.map((db) => (
                    <option key={db.key} value={db.key}>
                      {db.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>

          {/* 4. Configuración de Sincronización */}
          <Card className="flex flex-col gap-3 p-4">
            <SeccionSubtitleTitleGroup title="Configuración de Sincronización" ordinal={4} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Tipo de Procesamiento
                </label>
                <select
                  value={syncType}
                  onChange={(e) => setSyncType(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="automatic">Automático</option>
                  <option value="manual">Manual</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Periodicidad (hora del día)
                </label>
                <Input
                  type="time"
                  value={syncTime}
                  onChange={(e) => setSyncTime(e.target.value)}
                  className="w-full"
                />
              </div>
            </div>
          </Card>

          {/* 5. Log de Sincronización */}
          <Card className="flex flex-col gap-3 p-4">
            <SeccionSubtitleTitleGroup title="Log de Sincronización" ordinal={5} />
            <div className="border rounded-md p-4 bg-muted/30 min-h-[80px] flex items-center justify-center">
              <p className="text-xs text-muted-foreground">
                No hay registros de sincronización aún
              </p>
            </div>
          </Card>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {common.cancel}
          </Button>
          <Button onClick={handleSave} className="btn-primary">
            {common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
