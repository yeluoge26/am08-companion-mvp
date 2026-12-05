# Digital-human room pool — 2026-12-05

The application owns authentication, characters, conversations, memory, relationship prompts, quotas and input/output safety. Separate Xiaoya-compatible processes only transcribe microphone clips and render approved saved replies. The adapter never calls upstream chat or operator configuration endpoints.

## Rooms and queue

- Two independently configured renderer processes, databases/leases and RTC channels. Each process handles one room. Stable node ordering is required; changing an occupied node fails startup.
- A member can hold one active or queued request. FIFO queue defaults to 8 waiting users and a 60-second timeout. Slot reuse waits for confirmed renderer cleanup. Startup cancellation, failures and server restart recover persisted leases.
- Per-user default limit: 5 attempts/day. Default platform reserved duration limit: 2,400 seconds/day; maximum call: 120 seconds including renderer startup. Limits use UTC and are configurable.
- A shared loopback TTS proxy serializes speech generation across the two instances to avoid provider concurrency 429 responses. Original Xiaoya configuration remains unchanged and may independently compete for the same upstream TTS capacity.

## Credits and provider budgets

- User-approved price: **2 credits per full connected second**, 120/minute. The dialog explicitly quotes price, duration and maximum reservation before starting.
- Reserve maximum seconds multiplied by the snapshotted unit price. Queue and startup are free. Billing starts after client media readiness is acknowledged against an active server room. Incomplete trailing seconds are free. Thinking, speech and normal reply waiting count while connected.
- Settle once through the existing token ledger, releasing unused credits. Available balance and member monthly spending limits apply before any renderer call. Repeated stop does not double debit.
- Stop records its cutoff before remote cleanup; cleanup delays are not charged. Missing heartbeat stops billing at the last received heartbeat. Process restart stops old rooms and uses that cutoff, never charging downtime. Durable settlement retries reuse the saved charge.
- Readiness is a browser acknowledgment, not supplier-signed first-frame evidence. Unacknowledged rooms close after 10 seconds; missing client heartbeat closes after 15 seconds. A modified client can exploit at most the startup/readiness grace period.
- Operator supplied supplier estimate: **USD 0.20/minute**; platform daily estimate ceiling: **USD 1,000**. The separate duration/attempt caps can stop requests sooner.
- Before allocation, budget reserves `(requested seconds + 60 startup seconds) × estimated USD/minute / 60`. Started attempts retain this conservative estimate even when the customer was not charged. This is **not reconciled supplier billing**. Supplier invoice reconciliation, distributed workers and production load testing remain future work.
- Payment/recharge integration remains absent. Existing invitation/admin credits can fund test calls.

## Interfaces and privacy

- Member APIs: conversation call start; owned call status, ready, interrupt, transcribe, approved-message speak, stop; own call history at `/api/calls` and account export.
- Admin: `/admin/#admin/calls`; read access for superadmin/operations/finance/support; config edits for superadmin/operations. Pricing edits remain finance/superadmin. Configuration changes and settlement are audited.
- Camera stays on device. Audio clips go to server-side ASR and are not saved by this application. Upstream retention is a separate operational concern. TRTC credentials are short-lived and returned only to the owning member; provider keys stay server-side.
- Current renderer uses same-origin public `/assets/` portraits. Restricted private-media portraits are not enabled for renderer fetch. Age approval does not grant a public-media bypass.
- Calls use existing text-chat access and safety rules. This is turn-based recording/reply playback, not full-duplex conversation or video understanding.

## Deployment and rollback

- `scripts/setup-call-pool.py`: provisions the second independent renderer and shared TTS queue on the authorized renderer host. Keeps original upstream service unchanged.
- `scripts/configure-production-call-pool.py`: configures private `DIGITAL_HUMAN_NODES` and a 3 MB body limit for `/api/calls/`, preserving original environment/proxy backups. URLs/auth headers are never returned by admin reports.
- Deploy committed code using `scripts/update-production.py`, then enable `call_second` pricing and pool configuration through authenticated admin APIs. Existing production database and assets remain preserved.
- Disable the pool in the backend to end/settle current requests. Before rolling back to code without pool support, confirm no occupied slots or held call credits remain. Then restore the prior release; keep new tables for audit.

## Validation

- Automated tests cover distinct rooms, cross-user denial, FIFO advancement, cancellation while initializing, queue/heartbeat timeout, revocation, exact whole-second debit, idempotent settlement, restart recovery, unknown costs, monetary budget and monthly limits. RBAC tests cover pool read/write routes.
- Two real Vidu/TRTC rooms were allocated through the local QA application using a card.land portrait. Room IDs differed, third user queued, cross-user stop returned 404, and stopping one room left the other active. Queued cancellation charged zero; two connected API-readiness fixtures settled 12 and 8 credits without duplicate debit.
- Two concurrent real requests through the serialized TTS proxy both returned audio successfully.
- Mobile Chromium at 390 × 844 verified the dialog price/consent, queue-to-connected flow, readiness before recording, hangup receipt and released microphone tracks with controlled RTC/media fixtures. Real two-room API acceptance does not claim physical phone playback/voice quality verification.
- Physical iOS/Android microphone permissions, Bluetooth, autoplay, network handover and production-scale load testing remain outstanding.

## Asset and upstream boundaries

The user requires replacing all original Candy.ai imagery with commercially authorized card.land assets. See [asset migration](ASSET-MIGRATION.md). Thirty private previews are available; **full-site old-asset replacement is not complete**.

The separately installed renderer is based on cyber-xiaoya-live, whose source carries AGPL-3.0 and whose NOTICE excludes specified media, voices, personas and brand assets. This repository contains the original adapter/UI, not upstream assets or source. Dedicated installations retain upstream LICENSE/NOTICE. Source licensing is not a grant for excluded assets; applicable source-availability obligations still need review before wider distribution.
