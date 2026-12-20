# Validation: WhatsApp messages

[Plan](plan.md) · [Requirements](requerimientos.md) · [Constitution](../../constitución.md)

## Evidence and acceptance criteria

- **Consent:** a user without a phone number or consent appears as unavailable and receives nothing through either method. After consent is withdrawn, the next attempt is rejected. Only the user can change their own number.
- **Authorization:** without `whatsapp_message:send`, sending is rejected. A sender in company A cannot target a member of only company B. A pending invitee can receive an invitation only from a sender with invitation permission.
- **`wa.me`:** the URL uses the number without `+`, spaces, or dashes and encodes the text correctly. The invitation message contains no one-time link. The audit log records **link opened**, not **delivered**.
- **Cloud API:** in the Meta test environment, a utility template reaches a verified number. The delivered webhook updates the audit status and category. An unsigned or invalid webhook is rejected. Free text outside the 24-hour window is not attempted.
- **Alerts and OTP:** a synchronization failure sends one alert per incident to consenting users with access to that source. OTP is never offered through `wa.me`.
- **Privacy:** logs and exports do not include phone numbers or message bodies. Meta credentials do not reach the Client.
