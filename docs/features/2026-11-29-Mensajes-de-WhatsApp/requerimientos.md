# Requerimientos: Mensajes de WhatsApp

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requirements: WhatsApp messages in the interface

### Scope, decisions, and context

The interface lets users manage their WhatsApp number and consent, choose recipients, and send messages with the method configured by the company. Methods, costs, use cases, and permissions are defined in Server WhatsApp messages. Hiding a control in the interface does not replace Server authorization.

#### Account

- In **Cuenta**, the user can add, change, or remove their phone number in international format and opt in to WhatsApp messages. The consent text explains who can see the number and where messages come from.
- Withdrawing consent takes effect immediately and is confirmed with a dismissible notice.

#### Sending

- Show **Enviar por WhatsApp** only to users with `whatsapp_message:send` in the active company, in the places defined by each use case, such as a report or a generated file.
- The recipient picker lists members of the active company. Members without a phone number or consent appear disabled with a reason.
- With **`wa.me`**, show the draft and open the link in a new tab or the WhatsApp app. Explain that the user must press **Send** in WhatsApp; DATABI shows **Abierto en WhatsApp**, not **Enviado**.
- With the **Cloud API**, send from DATABI and show the delivery status reported by the Server. Show a loading state while sending and a localized error if sending fails.

#### Company settings

- In **Gestión de empresas**, a company Admin chooses the method for each use case. Show only the methods the Server allows for that use case. Cloud API appears disabled until the platform owner connects a Meta number.
- Show the Meta cost reference as an estimate, with its check date and a link to Meta's pricing.

User-facing labels, help, and errors are stored in the Client locale.

## Backend (BE) — Requirements: WhatsApp messages

### Scope, decisions, and context

DATABI users can send WhatsApp messages to other DATABI users who have opted in. DATABI supports two delivery methods as alternatives, not as sequential phases. A company chooses the method for each use case among those available. Both methods share the same recipients, consent, permissions, message catalog, and audit trail. Use cases beyond those listed here, such as marketing or conversations with end customers, must be agreed with stakeholders first. See Client WhatsApp messages.

#### Delivery methods

| | Click-to-chat link (`wa.me`) | WhatsApp Business Platform (Cloud API) |
|---|---|---|
| How it works | DATABI builds `https://wa.me/<number>?text=<encoded text>` and opens WhatsApp on the sender's phone or computer. The sender presses **Send** manually from their own WhatsApp account. | The Server sends the message from a DATABI business number through Meta's Cloud API, without manual action. |
| Meta cost | None. No payment method, account, or license is required. | No setup or monthly fee, but Meta requires a payment method and charges per delivered message. |
| Sender identity | The sender's personal or business WhatsApp number. | The DATABI business number. |
| Message format | Free text with a prefilled draft. The sender can edit it before sending. | Outside a 24-hour customer service window, only Meta-approved template messages can be sent. Free text is allowed only within 24 hours of the recipient's last message to the business number. |
| Delivery confirmation | None. DATABI only knows that the link was opened. | Sent, delivered, read, and failed statuses through webhooks. |
| Automation | Not possible; each message requires a person. | Possible, such as alerts triggered by the Server. |
| Recommended use | Occasional person-to-person messages. | Automated alerts, codes, and confirmed delivery. |

#### Meta pricing reference

Source: [Meta pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), checked on 2026-11-29. Costa Rica (`+506`) belongs to **Rest of Latin America**. Rates are in USD per delivered message, effective October 1, 2026, before volume tiers:

| Category | Typical DATABI use | Rate |
|---|---|---|
| Utility | Shared report, synchronization alert, invitation | ~$0.0113 |
| Authentication | Verification code (OTP) | ~$0.0113 |
| Service | Free-text reply within the 24-hour window, after 1,000 free messages per number per month | ~$0.0113 |
| Marketing | Promotions; out of scope | ~$0.0740 |

- Meta charges only for delivered messages and does not charge for messages users send to the business.
- Each business number receives 1,000 free service messages per month. Unused messages do not carry over. They apply only to free-text replies in an open window, not to messages DATABI initiates.
- Since October 1, 2026, utility templates are charged even inside an open window.
- A free entry point window opens when a user arrives from a Click-to-WhatsApp ad or a Facebook Page call-to-action and the business replies within 24 hours. Meta then charges for none of these four categories for up to 7 days. Some secondary sources still describe this as 72 hours. DATABI does not use ads, so this window does not affect its costs.
- Meta can change rates only on January 1, April 1, July 1, and October 1, and gives at least one month's notice. Present these figures as estimates and recheck them before each budget.
- During development, Meta provides a temporary test number that can send free messages to up to five verified recipient numbers.

#### Use cases and method availability

| Use case | Content | `wa.me` | Cloud API |
|---|---|---|---|
| Share a report or generated file | Report name and a DATABI link | Yes | Utility template |
| Synchronization failure alert | Source, table, and a link to its history | No; requires automation | Utility template |
| Company invitation | Company name and an instruction to check email or open the invitation | Yes, without the one-time link | Utility template with the one-time link |
| Free text between users | Text written by the sender | Yes | Only within the recipient's 24-hour window; otherwise use `wa.me` |
| Verification code (OTP) | One-time code | No; the sender would see the code | Authentication template |

- Messages never include report rows, amounts, credentials, or tokens, except the invitation link and OTP sent through the API. Links point to DATABI and require sign-in and existing permissions; a message never grants access.
- DATABI does not use OTP today. Before enabling it, stakeholders must decide which flow uses it, such as sign-in or phone verification. It does not replace email verification or password recovery by default.
- Synchronization alerts follow [synchronization observability](../2026-11-28-Observabilidad-de-sincronizacion/requerimientos.md) and are sent only to users who can read that source.

#### Recipients and consent

- A user can add an optional phone number to their account in international format (E.164). Only the user can edit it.
- Receiving WhatsApp messages requires explicit opt-in, stored with its timestamp. The user can withdraw consent at any time; DATABI stops sending immediately. Removing the phone number also withdraws consent.
- The opt-in text explains that members with send permission in the same company can see the number to send by `wa.me`, and that Cloud API messages come from the DATABI number.
- Users without a phone number or consent are listed as unavailable, not hidden or reported as errors.
- Treat the phone number as personal data: do not include it in logs or exports, and return it only to the user and authorized senders.

#### Authorization

- Add a company permission `whatsapp_message:send` (resource `whatsapp_message`, action `send`). The sender and recipient must both be members of the active company. Existing [tenant isolation](../2026-11-28-Acceso-y-empresas/requerimientos.md) applies.
- Company invitations are the exception: the recipient is a pending invitee and the sender must have permission to invite.
- System-triggered alerts and codes do not require a sender, but they follow the recipient's consent and resource permissions.
- A company Admin selects the method per use case. Cloud API is available only after the platform owner connects a verified Meta business number.

#### Audit and limits

- Record each attempt with company, sender or system trigger, recipient, use case, method, Meta category, timestamp, and result. For `wa.me`, the result is **link opened**, never **delivered**. For the Cloud API, store Meta's delivery status and pricing category from webhooks. Do not store message bodies beyond what the template requires.
- Apply per-sender and per-company rate limits, and prevent repeated alerts for the same incident.
- Validate Meta webhook signatures. Store Meta credentials as Server secrets per environment; never send them to the Client.

User-facing texts and template drafts are stored in the Server message catalog (`getServerTexts()`), following the [email catalog](../2026-11-28-Acceso-y-empresas/requerimientos.md) convention.

#### Open questions

- Who owns and pays for the Meta business account: DATABI with one shared number, or each company with its own number through Meta Embedded Signup?
- What monthly budget or message cap applies per company?
- Which flows use OTP, if any?
- Should the Cloud API process incoming replies, or should replies be directed to email or DATABI?
- What other WhatsApp uses do stakeholders want?
