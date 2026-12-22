This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Contrato de producto

Consulta la [constitución del cliente](constitución.md) para el alcance, el roadmap y las especificaciones por feature.

Para preparar el entorno, consulta [instalación](../../docs/features/2026-11-28-Entorno-de-desarrollo/requerimientos.md#instalación) y [mapa del proyecto](../../docs/features/2026-11-28-Entorno-de-desarrollo/requerimientos.md#mapa-del-proyecto).

## SharedTypes

El [manifiesto](package.json) enlaza el [workspace de contratos](../../packages/sharedtypes) mediante el alias `@ikxvxn/databi-sharedtypes`. Consulta el [README del monorepo](../../README.md) para instalar y arrancar ambas apps con recompilación automática de contratos.

Consulta también los [estándares y especificaciones transversales del Servidor](../databi-server).

##  Getting Started

Desde la raíz, para arrancar solo el cliente:

```bash
pnpm exec turbo run dev --filter=databi-app...
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

Configura el proyecto con los [comandos de CI y despliegue del monorepo](../../README.md#ci-y-despliegue).
