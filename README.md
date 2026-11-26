This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Contratos compartidos

Client consume `@ikxvxn/databi-sharedtypes` desde una versión npm fija. Para una
instalación nueva:

```powershell
npm ci
npm run dev
```

Los cambios al contrato se hacen y compilan en
[DATABI-SharedTypes](https://github.com/IKxvxn/databi-sharedtypes), luego se
publica una versión explícita y se actualizan Client y Server junto con sus
lockfiles. Los builds normales no publican ni actualizan SharedTypes
implícitamente.

## Estándares y especificaciones full-stack

El estándar de ingeniería y los specs compartidos se mantienen en
[DATABI-Server/docs](https://github.com/IKxvxn/DATABI-Server/tree/main/docs), incluida la carpeta
[docs/specs](https://github.com/IKxvxn/DATABI-Server/tree/main/docs/specs).

##  Getting Started

First run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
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

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
