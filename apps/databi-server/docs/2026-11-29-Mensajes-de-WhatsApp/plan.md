# Plan: WhatsApp messages

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Implementation and rollout

1. In SharedTypes, add the `whatsapp_message` resource and `send` action to the [authorization contract](../../../databi-sharedtypes/src/authorization.ts). Add DTOs for the phone number, consent, recipients, method settings, and send result. Seed `whatsapp_message:send` for Admin, and assign other roles only after stakeholder approval.
2. Add the phone number and consent timestamp to the [user model](../../models/userModel.ts), editable only through the authenticated account endpoint. Validate E.164 format on the Server.
3. Create a messaging service with one interface and two adapters:
   - **Link adapter:** builds the encoded `wa.me` URL from catalog text and records **link opened**.
   - **Cloud API adapter:** sends approved templates, or free text within an open window, and processes signed status webhooks.
   Both adapters check permission, membership, consent, and rate limits before running.
4. Store the per-company method settings and the audit log in new models. Configure Meta credentials, the phone number ID, and the webhook secret as environment variables, and add readiness checks similar to the [mailer](../../utils/mailer.ts).
5. Connect the triggers: report sharing, invitations from the [invitation flow](../../services/emailVerificationService.ts), and synchronization alerts from the [synchronization run service](../../services/syncRunService.ts). Each trigger uses only the methods the requirements allow.
6. Submit template drafts for Meta approval before enabling Cloud API use cases. Develop with Meta's test number and five verified numbers; do not use production numbers until the account owner and budget are approved. Rollback disables the methods without deleting consent or audit records.
