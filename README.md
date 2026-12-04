# n8n-nodes-sortwell

Official **Sortwell** community node and trigger package for [n8n](https://n8n.io). Verify email addresses in real time, run inline batch verifications (1–100 emails), react to Sortwell webhook events with HMAC-SHA256 verification, and expose Sortwell as an AI Agent tool.

---

## Features

- **Real-Time Email Verification (`Email -> Verify`):** Deep SMTP handshakes, MX/DNS checks, syntax validation, disposable/catch-all/role-account detection, `subStatus` diagnostics, deliverability scoring (`0–100`), optional `Simplify Output`, and configurable HTTP timeout.
- **Inline Batch Verification (`Batch -> Verify Inline Batch`):** Verify up to 100 unique email addresses in a single synchronous API call with atomic credit reservation and automatic refund on unused credits, plus `List Jobs` and `Get Job`.
- **Native REST Hook Trigger (`Sortwell Trigger`):** Automatically subscribes and unsubscribes via Sortwell REST Hooks for `batch.completed`, `credits.low`, `verification.single`, or `*` events, with built-in `X-Sortwell-Signature` HMAC-SHA256 verification.
- **Account & Webhook Management:** Query remaining credits and plan (`Account -> Get Balance & Quota`) with full multi-item `pairedItem` support, plus list webhook subscriptions, send test pings, and inspect delivery logs.
- **n8n AI Agent Tool (`usableAsTool: true`):** Attach the Sortwell node directly as a tool inside n8n AI Agent workflows.

---

## Installation

### Method 1: In n8n Dashboard (Recommended)

1. Open your n8n instance.
2. Navigate to **Settings** > **Community Nodes**.
3. Click **Install**.
4. Enter package name: `n8n-nodes-sortwell`
5. Agree to the risks and click **Install**.

### Method 2: Self-Hosted / Docker

```bash
npm install n8n-nodes-sortwell
```

---

## Credentials Setup

1. In Sortwell, open [Developers & API Keys](https://app.sortwell.xyz/developers) (or **Settings > API Keys**).
2. Generate a scoped API key (starts with `sw_live_...`) with the scopes your workflows require (`account:read`, `verify:write`, `batches:read`, `batches:write`, `webhooks:read`, `webhooks:write`).
3. In n8n, create a **Sortwell API** credential:
   - **API Key:** Paste your `sw_live_...` key.
   - **Base URL:** Keep default `https://app.sortwell.xyz` (or set a custom staging/self-hosted URL).
4. Click **Save** — n8n tests the connection against `GET /api/v1/account`.

---

## Nodes & Operations

### 1. Sortwell (Action & AI Agent Tool Node)

#### Resource: `Email`
- **Verify** (`POST /api/v1/verify`)
  - Input: `Email` (e.g. `{{ $json.email }}`)
  - Additional Options: `Simplify Output` (boolean), `Timeout (ms)` (default `35000`)
  - Output example:
    ```json
    {
      "id": "ver_01JXYZ...",
      "email": "alex@company.com",
      "status": "valid",
      "subStatus": "deliverable",
      "sub_status": "deliverable",
      "score": 96,
      "isSafeToSend": true,
      "reason": null,
      "domain": "company.com",
      "isDisposable": false,
      "isCatchAll": false,
      "isRoleAccount": false,
      "isFreeEmail": false,
      "isDeliverable": true,
      "latencyMs": 384,
      "createdAt": "2026-12-04T12:00:00.000Z",
      "creditsRemaining": 845
    }
    ```

#### Resource: `Batch`
- **Verify Inline Batch** (`POST /api/v1/verify/batch`) — Accepts a comma/newline-separated string or JSON array of 1–100 unique emails plus optional `Job Name`.
- **List Jobs** (`GET /api/v1/batch`) — Filter by `status` and `limit` (1–50).
- **Get Job** (`GET /api/v1/batch?id=...`) — Retrieve status and counts for a specific `jobId`.

#### Resource: `Account`
- **Get Balance & Quota** (`GET /api/v1/account`) — Returns `id`, `email`, `name`, `plan`, and `creditsRemaining` for every incoming item.

#### Resource: `Webhook`
- **List Subscriptions** (`GET /api/v1/hooks`)
- **Send Test Ping** (`POST /api/v1/hooks/test`)
- **Get Delivery Logs** (`GET /api/v1/hooks/deliveries`)

### 2. Sortwell Trigger (Webhook Trigger Node)

- **Events:** `batch.completed`, `credits.low`, `verification.single`, or `*` (All Events).
- **Verify Signature:** Enabled by default — validates `X-Sortwell-Signature` (HMAC-SHA256) using the secret issued when n8n registers the webhook subscription.

---

## Workflow Templates

Ready-to-import JSON workflow templates are included in [`templates/`](templates/):
- [`templates/google-sheets-clean-leads.json`](templates/google-sheets-clean-leads.json) — Google Sheets Trigger -> Sortwell Verify -> IF (`isSafeToSend`) -> CRM / Quarantine
- [`templates/form-capture-guard.json`](templates/form-capture-guard.json) — Form Webhook -> Sortwell Verify -> Slack Accept / Quarantine
- [`templates/batch-completed-alert.json`](templates/batch-completed-alert.json) — Sortwell Trigger (`batch.completed`) -> Slack Summary
- [`templates/low-credit-slack-alert.json`](templates/low-credit-slack-alert.json) — Sortwell Trigger (`credits.low`) -> Slack Alert

---

## Development & QA

```bash
npm install
npm run lint
npm test
npm run build
```

---

## Support & Resources

- **Sortwell Website:** [https://www.sortwell.xyz](https://www.sortwell.xyz)
- **Integrations Docs:** [https://www.sortwell.xyz/docs/integrations#n8n](https://www.sortwell.xyz/docs/integrations#n8n)
- **API & Webhooks Docs:** [https://www.sortwell.xyz/docs/api](https://www.sortwell.xyz/docs/api)
- **Report Issues:** [https://github.com/futureceptindia/n8n-nodes-sortwell/issues](https://github.com/futureceptindia/n8n-nodes-sortwell/issues)

---

## License

[MIT](LICENSE)
