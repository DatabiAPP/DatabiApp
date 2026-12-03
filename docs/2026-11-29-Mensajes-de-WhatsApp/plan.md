# Plan: WhatsApp messages in the interface

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Implementation and rollout

1. Add the phone number and consent controls to the [account page](<../../src/app/(dashboard)/cuenta/page.tsx>) through the existing authentication service.
2. Create a WhatsApp API service using [`apiClient`](../../src/api/apiClient.ts) and a reusable send dialog for recipients, the draft, and the result. For `wa.me`, open the URL returned by the Server instead of building it in the Client.
3. Add method settings per use case to [company management](<../../src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx>) and use [`useCompanyPermissions`](../../src/hooks/useCompanyPermissions.ts) to show the send controls.
4. Release after the matching SharedTypes contract and Server endpoints are available.
