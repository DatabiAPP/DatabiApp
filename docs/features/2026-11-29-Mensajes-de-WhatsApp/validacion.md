# Validación: Mensajes de WhatsApp

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validation: WhatsApp messages in the interface

### Evidence and acceptance criteria

- **Account:** an invalid number shows a localized error. After saving a number and consent, reloading keeps both. Withdrawing consent removes the user from the available recipients.
- **Permissions:** without `whatsapp_message:send`, **Enviar por WhatsApp** is not shown. Changing the active company updates the controls and recipients.
- **`wa.me`:** the dialog opens WhatsApp with the draft and shows **Abierto en WhatsApp**, never **Enviado**.
- **Cloud API:** the dialog shows a loading state and then the status reported by the Server. A failure shows an error without losing the draft.
- **Settings:** Cloud API appears disabled while no Meta number is connected. Only methods allowed for each use case can be chosen.

## Backend (BE) — Validation: WhatsApp messages

### Evidence and acceptance criteria

- **Consent:** a user without a phone number or consent appears as unavailable and receives nothing through either method. After consent is withdrawn, the next attempt is rejected. Only the user can change their own number.
- **Authorization:** without `whatsapp_message:send`, sending is rejected. A sender in company A cannot target a member of only company B. A pending invitee can receive an invitation only from a sender with invitation permission.
- **`wa.me`:** the URL uses the number without `+`, spaces, or dashes and encodes the text correctly. The invitation message contains no one-time link. The audit log records **link opened**, not **delivered**.
- **Cloud API:** in the Meta test environment, a utility template reaches a verified number. The delivered webhook updates the audit status and category. An unsigned or invalid webhook is rejected. Free text outside the 24-hour window is not attempted.
- **Alerts and OTP:** a synchronization failure sends one alert per incident to consenting users with access to that source. OTP is never offered through `wa.me`.
- **Privacy:** logs and exports do not include phone numbers or message bodies. Meta credentials do not reach the Client.
