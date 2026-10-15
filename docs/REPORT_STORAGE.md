# Almacenamiento de archivos de reportes

La generación de archivos guardados utiliza Vercel Blob privado. Tanto la descarga como la vista previa de PDF y Excel pasan por el servidor y necesitan acceso al mismo almacén donde se guardó el archivo.

## Configuración local

1. Obtener el token de lectura y escritura del almacén privado de Vercel Blob utilizado por este entorno.
2. Definir `BLOB_READ_WRITE_TOKEN` en `Servidor/.env`, siguiendo `Servidor/.env.example`. No colocar este secreto en el cliente, en variables `NEXT_PUBLIC_*`, en el repositorio ni en mensajes de diagnóstico.
3. Reiniciar el proceso del servidor para cargar la variable. No es necesario actualizar dependencias.
4. Generar un reporte nuevo en PDF y otro en Excel. Esperar el estado **Completado** y comprobar tanto **Vista previa** como **Descargar**.

En despliegues, configurar la variable en el entorno que ejecuta el servidor. Un token de otro almacén no permite recuperar los archivos del almacén original.

## Diagnóstico

- **Almacenamiento no configurado (503):** falta el token o está vacío. La creación se rechaza antes de guardar un trabajo pendiente. También se informa esta causa al intentar descargar o previsualizar un archivo completado.
- **Fallido:** la generación no produjo un archivo disponible. Sus acciones de vista previa y descarga permanecen deshabilitadas. Configurar el almacenamiento no convierte los registros fallidos anteriores en archivos: hay que generar nuevamente el reporte.
- **Completado, pero no se puede descargar:** comprobar que el token corresponde al almacén original y que el archivo todavía existe. El estado guardado no verifica la disponibilidad actual del archivo.
- La vista previa usa el mismo endpoint que la descarga. Si ambos fallan, comprobar primero la respuesta de ese endpoint y la configuración del servidor, no el visor de PDF o Excel.

Las pruebas automatizadas de exportación simulan Vercel Blob para verificar bytes, permisos y estados. No validan las credenciales ni la disponibilidad del almacén real.
