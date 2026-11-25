'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectOptions } from '@/components/SelectOptions';
import { Spinner } from '@/components/ui/spinner';
import { useAppSelector } from '@/hooks/useStore';
import { useGeoData } from '@/hooks/useGeoData';
import {
  selectProvincias,
  selectCantonsByProvincia,
  selectDistritosByCanton,
} from '@/store/geoSlice';
import { getAncestryByCodigoPostal, type IGeoAncestry } from '@/api/geoService';

/**
 * Página de demostración de los endpoints /geo: cascada provincia → cantón →
 * distrito (con el código postal resultante) y búsqueda inversa por código
 * postal. No forma parte de ningún flujo de negocio real.
 */
export default function DemoGeoPage() {
  // ── Cascada provincia → cantón → distrito ──────────────────────────────
  const [province, setProvince] = useState('');
  const [canton, setCanton] = useState('');
  const [distrito, setDistrito] = useState<number | undefined>(undefined);

  const provincias = useAppSelector(selectProvincias);
  const cantonsByProvincia = useAppSelector(selectCantonsByProvincia);
  const distritosByCanton = useAppSelector(selectDistritosByCanton);
  const { loadingCantones, loadingDistritos } = useGeoData({ province, canton });

  const provinceOptions = new Map(provincias.map((p) => [p.idProvincia, p.nombre]));
  const cantonOptions = new Map(
    (province ? (cantonsByProvincia[Number(province)] ?? []) : []).map((c) => [
      c.idCanton,
      c.nombre,
    ])
  );
  const distritoList = canton ? (distritosByCanton[Number(canton)] ?? []) : [];
  const distritoOptions = new Map(distritoList.map((d) => [d.idDistrito, d.nombre]));
  const selectedDistrito = distritoList.find((d) => d.idDistrito === distrito);

  // ── Búsqueda inversa por código postal ─────────────────────────────────
  const [codigoPostalInput, setCodigoPostalInput] = useState('');
  const [ancestry, setAncestry] = useState<IGeoAncestry | null | undefined>(undefined);
  const [searching, setSearching] = useState(false);

  async function handleBuscarCodigoPostal() {
    const codigo = Number(codigoPostalInput);
    if (!codigoPostalInput || Number.isNaN(codigo)) return;
    setSearching(true);
    const result = await getAncestryByCodigoPostal(codigo);
    setAncestry(result);
    setSearching(false);
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup
        title="Demo: catálogo geográfico y códigos postales"
        description="Muestra en vivo los endpoints /geo: cascada provincia/cantón/distrito y búsqueda por código postal."
        Icon={MapPin}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Provincia → Cantón → Distrito</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label>Provincia</Label>
                <SelectOptions
                  options={provinceOptions}
                  value={province ? Number(province) : undefined}
                  onChange={(v) => {
                    setProvince(v !== undefined ? String(v) : '');
                    setCanton('');
                    setDistrito(undefined);
                  }}
                  placeholder="Seleccione provincia"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Cantón</Label>
                <SelectOptions
                  options={cantonOptions}
                  value={canton ? Number(canton) : undefined}
                  onChange={(v) => {
                    setCanton(v !== undefined ? String(v) : '');
                    setDistrito(undefined);
                  }}
                  disabled={!province || loadingCantones}
                  loading={loadingCantones}
                  placeholder="Seleccione cantón"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Distrito</Label>
                <SelectOptions
                  options={distritoOptions}
                  value={distrito}
                  onChange={setDistrito}
                  disabled={!canton || loadingDistritos}
                  loading={loadingDistritos}
                  placeholder="Seleccione distrito"
                />
              </div>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-sm">
              <span className="text-muted-foreground">Código postal: </span>
              <span className="font-semibold">{selectedDistrito?.codigoPostal ?? '—'}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Buscar por código postal</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex gap-2">
              <Input
                value={codigoPostalInput}
                onChange={(e) => setCodigoPostalInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Ej. 10101"
                inputMode="numeric"
              />
              <Button onClick={handleBuscarCodigoPostal} disabled={searching}>
                {searching ? <Spinner className="size-4" /> : 'Buscar'}
              </Button>
            </div>

            {ancestry === null && (
              <p className="text-sm text-destructive">
                No se encontró ningún distrito con ese código postal.
              </p>
            )}
            {ancestry && (
              <div className="rounded-md border bg-muted/30 p-3 text-sm flex flex-col gap-1">
                <span>
                  <span className="text-muted-foreground">Provincia: </span>
                  {ancestry.provincia.nombre}
                </span>
                <span>
                  <span className="text-muted-foreground">Cantón: </span>
                  {ancestry.canton.nombre}
                </span>
                <span>
                  <span className="text-muted-foreground">Distrito: </span>
                  {ancestry.distrito.nombre}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
