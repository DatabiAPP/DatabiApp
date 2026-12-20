# Requirements: WhatsApp messages in the interface

[Plan](plan.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Scope, decisions, and context

The interface lets users manage their WhatsApp number and consent, choose recipients, and send messages with the method configured by the company. Methods, costs, use cases, and permissions are defined in [Server WhatsApp messages](../../../DATABI-Server/docs/2026-11-29-Mensajes-de-WhatsApp/requerimientos.md). Hiding a control in the interface does not replace Server authorization.

### Account

- In **Cuenta**, the user can add, change, or remove their phone number in international format and opt in to WhatsApp messages. The consent text explains who can see the number and where messages come from.
- Withdrawing consent takes effect immediately and is confirmed with a dismissible notice.

### Sending

- Show **Enviar por WhatsApp** only to users with `whatsapp_message:send` in the active company, in the places defined by each use case, such as a report or a generated file.
- The recipient picker lists members of the active company. Members without a phone number or consent appear disabled with a reason.
- With **`wa.me`**, show the draft and open the link in a new tab or the WhatsApp app. Explain that the user must press **Send** in WhatsApp; DATABI shows **Abierto en WhatsApp**, not **Enviado**.
- With the **Cloud API**, send from DATABI and show the delivery status reported by the Server. Show a loading state while sending and a localized error if sending fails.

### Company settings

- In **Gestión de empresas**, a company Admin chooses the method for each use case. Show only the methods the Server allows for that use case. Cloud API appears disabled until the platform owner connects a Meta number.
- Show the Meta cost reference as an estimate, with its check date and a link to Meta's pricing.

User-facing labels, help, and errors are stored in the Client locale.
