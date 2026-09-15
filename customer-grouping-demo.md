# Demo de agrupacion de clientes

Este ejemplo carga datos ficticios en la fuente `6a892d05836908e566a2227a`.
Los documentos se escriben en la coleccion dinamica `customer_6a892d05836908e566a2227a`.

## Cargar o reemplazar la demo

Desde `DATABI-Server`:

```powershell
npm run seed:customer-grouping-demo
```

El script elimina primero sus documentos anteriores usando:

```text
demoGroupingKey = customer-grouping-demo-2026-09
```

No elimina ni actualiza clientes reales.

La demo crea 70 clientes: 10 para cada provincia de Costa Rica.
Cada documento contiene, entre otros, estos parametros:

```json
{
  "economicGroup": "Grupo Pacifico",
  "clientType": "Mayorista",
  "customerType": "Corporativo",
  "country": "CR",
  "geoZone": "Pacifico Norte",
  "segment": "Premium",
  "zone": "Pacifico Norte Urbana",
  "route": "Ruta 2",
  "executive": "Carla",
  "personalId": "DEMO-ID-025",
  "location": {
    "provincia": "Guanacaste",
    "canton": "Liberia",
    "distrito": "Distrito 1"
  }
}
```

## Como probarlo

En Reportes > Clientes, selecciona la fuente indicada y el reporte `customer-list`.
En **Agrupar por**, prueba:

- Provincia (`location.provincia`): 7 bloques.
- Canton (`location.canton`): varios cantones repetidos entre provincias.
- Grupo economico (`economicGroup`): 4 grupos.
- Ejecutivo (`executive`): 5 grupos.
- Segmento (`segment`): 3 grupos.

Cada grupo muestra sus clientes ordenados y una fila `Total` al final. Las columnas
numericas `Balance`, `Credit limit` y `Available` se suman en esa fila.

En **Filtrar por**, prueba combinaciones como:

```text
location.provincia = Guanacaste
economicGroup = Grupo Pacifico
clientType = Mayorista
executive = Carla
```

El filtro se aplica antes de agrupar. Por ejemplo, `location.provincia = Guanacaste`
seguido de agrupar por `economicGroup` muestra solo los grupos economicos de esa provincia.

## Limpiar la demo

El mismo comando la reemplaza de forma segura. Para eliminarla sin volver a cargarla,
ejecuta una eliminacion limitada a la coleccion y al `demoGroupingKey` anterior.
