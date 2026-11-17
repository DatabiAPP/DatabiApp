# Servidor DATABI

## Desarrollo con SharedTypes local

La dependencia `@ikxvxn/databi-sharedtypes` usa [DATABI-SharedTypes](../DATABI-SharedTypes) mediante una ruta local. Mantén ambos repositorios en la estructura actual del proyecto.

Desde esta carpeta, para preparar una instalación nueva:

```powershell
npm --prefix ../DATABI-SharedTypes ci
npm ci
npm run dev
```

`predev` y `prebuild` compilan SharedTypes antes de iniciar el servidor o construirlo. Si modificas SharedTypes con el servidor abierto, reinicia `npm run dev` para recompilar y cargar los cambios.
