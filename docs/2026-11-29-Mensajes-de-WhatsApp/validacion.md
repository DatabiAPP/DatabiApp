# Validation: WhatsApp messages in the interface

[Plan](plan.md) · [Requirements](requerimientos.md) · [Constitution](../../constitución.md)

## Evidence and acceptance criteria

- **Account:** an invalid number shows a localized error. After saving a number and consent, reloading keeps both. Withdrawing consent removes the user from the available recipients.
- **Permissions:** without `whatsapp_message:send`, **Enviar por WhatsApp** is not shown. Changing the active company updates the controls and recipients.
- **`wa.me`:** the dialog opens WhatsApp with the draft and shows **Abierto en WhatsApp**, never **Enviado**.
- **Cloud API:** the dialog shows a loading state and then the status reported by the Server. A failure shows an error without losing the draft.
- **Settings:** Cloud API appears disabled while no Meta number is connected. Only methods allowed for each use case can be chosen.
