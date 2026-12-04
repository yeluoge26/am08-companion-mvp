# Adult-content access — 2026-12-05

Only an account with independently verified age of at least 22, current approval and explicit opt-in can access a character classified `adult`. Birthdays are evaluated using UTC dates (the stricter boundary until a local birthday is complete in UTC). A declared birthday or checked box never grants access. Verification expires after one year; expired requests can be resubmitted. Revocation disables access immediately on subsequent requests and during streamed reply processing.

The member settings page accepts a birthday and consent to verification. An authorized reviewer records completed independent verification, confirmed birthday, method and a non-sensitive evidence reference. Do not place identity documents or document numbers in notes. Approval is an attestation by the operator, **not** an integrated identity-verification vendor. No real users have been approved automatically. Users must opt in after approval.

Admin tabs: **22 岁访问审批** and **角色内容分级**. Superadmin and reviewer can approve/revoke and classify. Operations can read classifications but cannot approve age. Other staff roles have no verification access. Self-approval and stale writes are rejected; decisions are audited.

Classification: `standard`, `adult`, `pending`, `blocked`. Pending and blocked are hidden from members. Lists, detail, favorites, conversations, memory, relationships, exports, catalog bootstrap and active call operations apply the access check. Restricted old asset paths return 404; authorized delivery uses `/private-media/:character/:kind` with `private, no-store` and byte-range support. Restricting a shared image also prevents reusing it through a newly created ordinary character.

Important rollout limits:

- Existing legacy characters retain their old ordinary classification until reviewed, and are explicitly marked **旧目录待复核** in the admin tab. This is not a claim that the legacy corpus has passed a content audit. New imports must start pending and use private media; do not auto-publish them.
- Previously public/CDN-cached media cannot be recalled by changing application permissions. Purge any existing external cache before reclassifying public assets for release. New restricted media must never be uploaded to a public bucket/cache or committed to the public repository.
- The current reverse proxy forwards all paths to the application; adding a direct static alias for restricted media would bypass these checks.
- A user's opt-out cannot erase content already displayed/downloaded. It prevents subsequent requests. Existing text or media previously copied elsewhere is outside server revocation.
- Renderer private-media handoff and multi-room accounting remain a subsequent stage. Digital-human production availability remains disabled during this rollout; no payment integration is enabled.

Verified: 129 automated tests at initial rollout, including exact 22nd birthday, unverified/approved-but-not-opted-in states, cross-account denial, stale approvals, immediate revocation, old conversation/asset/bootstrap access and private range requests. Mobile browser UI completed request → independent admin approval of a synthetic fixture → member opt-in. Test approval is local only.

Deployment now targets the authorized LAN host via environment-configurable SSH, using sudo for the deployment account. Release archives contain a committed Git revision, not uncommitted workspace files. Migration had omitted the daily backup timer; it was restored and a fresh consistent backup succeeded.
