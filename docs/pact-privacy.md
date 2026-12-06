# ScrollRot Accountability Pacts — Architecture, Privacy & Abuse Controls

## 1. Ephemeral Storage: Upstash Redis (`24h` TTL)

- **Why Upstash Redis over Supabase Free Tier**: Supabase free-tier databases auto-pause after inactivity windows and require heavier connection pooling / lifecycle management. Upstash Redis HTTP REST works natively in serverless/Edge environments with sub-10ms reads and built-in `EX 86400` TTL auto-expiration.
- **Zero Permanent Account Footprint**: ScrollRot has no login, no user table, and no persistent server database. Every Pact key (`scrollrot:pact:<id>`) self-destructs 24 hours after creation.
- **Local Development / Offline Fallback**: When `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are unset, `apps/web/lib/pactStore.ts` falls back to an in-memory TTL store so local development and Vitest API tests run cleanly with zero external credentials.

## 2. Cryptographic & Abuse Controls

| Threat                                         | Mitigation                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sequential Pact ID enumeration                 | `12`-character cryptographic URL-safe random ID (`generatePactId`), yielding $64^{12}$ space; IDs shorter than 10 chars return `400`.                                                                                                                                                                                                          |
| Unauthorized friend tampering with Pact status | Separate `32`-char secret `ownerToken` returned only once on `POST /api/pact`. Stored server-side as a SHA-256 hex digest (`ownerTokenHash`) and verified in constant time. `GET /api/pact/[id]` never returns `ownerTokenHash`.                                                                                                               |
| SSRF via Discord/Slack Webhook URLs            | `validateWebhookUrl()` requires `https:`, rejects userinfo credentials, blocks `localhost`, `.local`, `.internal`, IPv4/IPv6 literals, non-443 ports, and only permits `discord.com`/`discordapp.com` (`/api/webhooks/...`) and `hooks.slack.com` (`/services/...`). Outgoing webhook calls set `redirect: "manual"` and a 3.5s abort timeout. |
| API / Redis write flooding                     | IP-scoped Redis/memory sliding counters (`15/hr` for `POST /api/pact`, `180/hr` per IP+Pact for `/event`) return HTTP `429`.                                                                                                                                                                                                                   |

## 3. Consent, Mercy & Dignity Guarantees

1. **Consent Screen Before Any Network Request**: The extension UI presents explicit checkboxes before calling `/api/pact`:
   - Public countdown & status link (`Local Timer Only` option stays 100% offline).
   - Opt-in periodic heartbeat (`2m` alarm interval).
   - Opt-in excuse reveal (OFF by default; even if broken, `brokenExcuse` is stripped from `GET /api/pact/[id]` unless `shareExcuseConsent` was explicitly enabled at Pact creation).
2. **5-Minute Offline Grace Window (`went_dark`)**: Laptop sleep, closed lid, or flaky Wi-Fi after heartbeat opt-in never marks a Pact as broken. Missing heartbeats for >5 minutes display `🌫️ HEARTBEAT WENT DARK` rather than `🔴 PACT BROKEN`.
3. **Honest Forfeit**: Life happens (emergencies, real plans). Clicking **Forfeit Pact Honestly** transitions the session to `🤝 FORFEITED HONESTLY` with neutral, respectful copy.
4. **Friend-Initiated WhatsApp Roasts**: ScrollRot never sends WhatsApp messages automatically; the WhatsApp share button on `/pact/[id]` opens `https://wa.me/?text=...` only when a friend manually taps it.
