# Pivoteo de reportes

## Objetivo

El pivote transforma los valores únicos de un parámetro categórico en columnas
dinámicas. La implementación es genérica y no contiene reglas específicas para
clientes, productos u otros tipos de reporte.

La matriz se define mediante tres grupos:

- **Eje de columnas:** un parámetro categórico marcado como `pivotable`.
- **Eje de filas:** las dimensiones seleccionadas en **Agrupaciones**, en el
  orden en que aparecen.
- **Métricas:** las columnas numéricas del reporte, procesadas mediante la
  operación seleccionada.

Por ejemplo:

```text
Eje de columnas: Provincia
Eje de filas: Moneda -> Cliente
Métrica: Monto Final Neto
```

produce una fila por combinación de moneda y cliente, y una columna por
provincia y métrica.

## Nivel de detalle

El selector de filas ofrece dos modos:

- **Detalle:** conserva las columnas descriptivas visibles del reporte y
  calcula la suma por cada combinación de fila y valor pivotado.
- **Total por columnas:** elimina las dimensiones descriptivas y calcula una
  suma general por cada valor del eje de columnas. Si el reporte contiene
  moneda, se conserva como dimensión para no mezclar CRC y USD.

## Flujo del cliente

1. El servidor entrega la definición del reporte y marca los parámetros
   categóricos pivotables con `pivotable: true`.
2. El cliente presenta esos parámetros en **Mostrar por columnas**.
3. **Agrupaciones** combina parámetros y columnas descriptivas no numéricas del
   reporte.
4. Al seleccionar un pivote, el cliente:
   - aplica los filtros locales;
   - descarta filas recibidas con `rowType: 'subtotal'`;
   - agrupa por la combinación completa de dimensiones seleccionadas;
   - crea columnas para cada valor único del parámetro pivotado;
   - aplica la operación seleccionada a cada métrica numérica;

- si hay agrupaciones, reutiliza el agrupador local para ordenar los niveles y calcular sus subtotales;
- si no hay agrupaciones, agrega subtotales por la primera dimensión descriptiva.

Los subtotales se calculan por moneda. Un subtotal nunca combina importes de
monedas diferentes. La dirección ascendente o descendente de cada agrupación
se aplica también en el modo de pivote detallado.

El campo del eje de columnas no puede ser simultáneamente una agrupación de
filas. En **Total por columnas**, las agrupaciones no se aplican y el modal
explica la restricción. La comparativa interanual tiene columnas fijas de
períodos y variaciones: admite condiciones, pero no pivoteo ni agrupaciones.

## Dimensiones geograficas del listado de clientes

La ubicacion almacenada usa identificadores (`provinceId`, `cantonId`,
`districtId`), mientras que el catalogo ofrece `location.provincia`,
`location.canton` y `location.distrito`. El servidor resuelve sus nombres con
`GeoDataCache` antes de devolver el listado, conservando los identificadores.
Asi las condiciones, agrupaciones y pivotes locales usan las mismas claves
del catalogo. Una ubicacion ausente sigue siendo un grupo vacio.

Las regresiones cubren la salida desde identificadores reales y el recorrido
del modal hasta la tabla: aplicar agrupacion por provincia, mostrar sus
subtotales y filtrar una provincia sin perder la agrupacion.

## Condiciones y plantillas

El modal reutiliza `ReportDialogContent`, `ModalFooter`, `FieldAddControl`,
`SubseccionTitleGroup`, `ExpandableListItem` y `StatItem`. Usa el espaciado de
los formularios de parametros: separacion de cuatro unidades entre campos y
secciones, y etiquetas sobre los controles.

Cada agrupacion o condicion muestra un resumen plegable. Agregar un campo
abre su editor; solo un editor por lista permanece abierto. Las agrupaciones
conservan su prioridad numerada y sus acciones de subir, bajar y quitar. Los
paneles plegados mantienen sus valores, pero no participan en la navegacion
por teclado ni en la lectura de controles activos.

`ReportFilterOperatorEnum` define los operadores y `getReportFilterOperators`
selecciona los compatibles con el tipo del campo en shared types.
`ReportPivotAggregationEnum` define el catalogo de agregaciones; su existencia
no habilita automaticamente todas las agregaciones en la interfaz. El pivote
actual mantiene suma y la presenta como informacion, no como un input editable.

Las interacciones del modal se comprueban sin navegador ni servidores:

```sh
npm run test:report-filters
```

Las condiciones se combinan con AND y un campo puede aparecer varias veces.
Los operadores y tipos persistidos pertenecen a shared types. El cliente valida
los valores usando el tipo del campo definido por el reporte, y valida las
fechas con las utilidades de período existentes.

Las plantillas mantienen el formato de JSON existente. La restauración valida
cada condición y dirección, conserva el orden de niveles y normaliza las
combinaciones incompatibles, sin confiar en casts de TypeScript.

Estos filtros se ejecutan sobre las filas del reporte recibidas por el cliente;
no son predicados MongoDB enviados al servidor. Las definiciones y parámetros
del catálogo siguen determinando los campos disponibles por reporte.

## Publicación de contratos

Desde el directorio `DATABI-SharedTypes`, ejecutar:

```sh
npm run publish:sharedtypes
```

El comando compila y ejecuta las pruebas del paquete, incrementa la versión
patch sin crear commits ni tags, y publica en npm. Requiere una sesión de npm
autenticada y permisos de publicación; no administra credenciales.

Después, en el cliente y en el servidor, actualizar la dependencia publicada:

```sh
npm install @ikxvxn/databi-sharedtypes@latest
```

No utilizar `npm link`, dependencias `file:` ni imports hacia el fuente local.
Los cambios nuevos de contrato requieren publicar el paquete antes de compilar
los consumidores; instalar `@latest` antes de publicar no incorpora esos cambios.

## Extensibilidad

La transformación trabaja con claves y metadatos del reporte, no con nombres
fijos. Para agregar un nuevo parámetro pivotable, el servidor solo debe
declararlo como parámetro categórico. No es necesario modificar la lógica del
cliente.

Las futuras agregaciones distintas de suma —por ejemplo conteo, promedio o
porcentaje— deben incorporarse como una estrategia de métrica, sin acoplarla a
un reporte concreto.

## Operaciones

La primera versión utiliza únicamente **Suma**. El motor conserva un punto de
extensión para agregar en el futuro otras operaciones sin acoplarlas a un
reporte concreto.

En modo **Total por columnas** no se agregan filas de subtotal adicionales,
porque cada fila de moneda ya representa el total general de sus columnas.

Los parámetros anidados, como `location.provincia`, se leen mediante el helper
compartido de rutas de fila. Esto permite pivotar valores anidados sin
aplanarlos previamente.

## Filas de subtotal

Los subtotales enviados por el origen se excluyen para evitar duplicar montos.
Los subtotales visibles se recalculan únicamente con filas de detalle. Cuando no
existe una intersección entre una dimensión y un valor pivotado, la tabla puede
mostrar el valor vacío según el renderizador de la tabla.
