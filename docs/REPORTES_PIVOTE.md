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
   - agrega subtotales por la primera dimensión del eje de filas.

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
