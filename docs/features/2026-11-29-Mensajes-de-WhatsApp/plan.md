# Plan: Mensajes de WhatsApp

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: WhatsApp messages in the interface

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../../apps/databi-client/constitución.md)

### Implementation and rollout

1. Add the phone number and consent controls to the [account page](<../../../apps/databi-client/src/app/(dashboard)/cuenta/page.tsx>) through the existing authentication service.
2. Create a WhatsApp API service using [`apiClient`](../../../apps/databi-client/src/api/apiClient.ts) and a reusable send dialog for recipients, the draft, and the result. For `wa.me`, open the URL returned by the Server instead of building it in the Client.
3. Add method settings per use case to [company management](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx>) and use [`useCompanyPermissions`](../../../apps/databi-client/src/hooks/useCompanyPermissions.ts) to show the send controls.
4. Release after the matching SharedTypes contract and Server endpoints are available.

## Backend (BE) — Plan: WhatsApp messages

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../../apps/databi-server/constitución.md)

### Implementation and rollout

1. In SharedTypes, add the `whatsapp_message` resource and `send` action to the [authorization contract](../../../packages/sharedtypes/src/authorization.ts). Add DTOs for the phone number, consent, recipients, method settings, and send result. Seed `whatsapp_message:send` for Admin, and assign other roles only after stakeholder approval.
2. Add the phone number and consent timestamp to the [user model](../../../apps/databi-server/models/userModel.ts), editable only through the authenticated account endpoint. Validate E.164 format on the Server.
3. Create a messaging service with one interface and two adapters:
   - **Link adapter:** builds the encoded `wa.me` URL from catalog text and records **link opened**.
   - **Cloud API adapter:** sends approved templates, or free text within an open window, and processes signed status webhooks.
   Both adapters check permission, membership, consent, and rate limits before running.
4. Store the per-company method settings and the audit log in new models. Configure Meta credentials, the phone number ID, and the webhook secret as environment variables, and add readiness checks similar to the [mailer](../../../apps/databi-server/utils/mailer.ts).
5. Connect the triggers: report sharing, invitations from the [invitation flow](../../../apps/databi-server/services/emailVerificationService.ts), and synchronization alerts from the [synchronization run service](../../../apps/databi-server/services/syncRunService.ts). Each trigger uses only the methods the requirements allow.
6. Submit template drafts for Meta approval before enabling Cloud API use cases. Develop with Meta's test number and five verified numbers; do not use production numbers until the account owner and budget are approved. Rollback disables the methods without deleting consent or audit records.
