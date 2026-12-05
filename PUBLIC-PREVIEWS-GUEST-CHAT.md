# Public previews and guest chat — 2026-12-05

## Public character previews

- `/#samples` lists published examples; every listed character has a preview on its detail page. These are editorial fiction, explicitly labelled as examples, never extracted from member chats. Private saved snippets remain separate.
- The initial batch contains 30 characters, two exchanges each (120 messages). It keeps 29 of the original samples. The unpublished prehistoric sample remains in the private import archive; the published character Wen Jing fills the thirtieth public slot.
- `/admin/#admin/previews`: edit, submit, publish/reject, unpublish, version history. Saving an edit immediately unpublishes the previous text. Optimistic version checks prevent stale approvals.
- Operations has `previews.write`, reviewers have `previews.review`; both have `previews.read`. Superadmin has all. Publication always checks current safety rules; public reads recheck visibility, age permissions, moderation and safety rules.
- Seeds create drafts once and never overwrite operator edits. `scripts/publish-character-previews.py` checks exact reviewed seed content before publishing through the review API. It does not bypass RBAC or audit.

## Guest experience

- Profile Start Chat leads to `/#guest/<characterId>` when signed out. An 18+ terms confirmation starts an anonymous session; adult-restricted characters remain inaccessible to all guests.
- Five successful AI replies total across characters in the same guest session. Opening a page, failed requests, interrupted streams and output-safety replacements do not consume the quota. Requests are serialized per guest and idempotent per request key. The sixth successful attempt is blocked server-side even if member quotas are disabled.
- Uses separate guest tables, not fake member accounts, so registration/retention data is not inflated. No credits, subscription, relationship growth, or long-term memory is granted. Model budget and global chat pause still apply.
- HttpOnly, SameSite cookie (Secure in production), strict Origin and guest CSRF checks. New-session and message limits also apply per IP to reduce reset abuse. This is browser-session accounting, not a verified-person identity limit; clearing cookies or using another browser cannot be perfectly prevented without identity verification.
- Sessions expire after 30 days; expired rows and dependent records are purged on subsequent guest-session creation. Guest chat history is not automatically transferred to a member account on signup; this is disclosed before starting.
- Input/output rule hits are recorded in the existing safety queue with a guest reference and no member identity. Provider spend remains in the platform model budget ledger; payment/image providers remain untouched.

## Validation

151 automated tests passed, including guest concurrency, retry/idempotency, failure/interruption quota, shared cross-character limit after restart, age restriction, preview review/version transitions and staff-role separation. Mobile browser QA covers public preview, starting without login, five streamed replies, exhausted state and zero horizontal overflow. The provider is mocked in automated tests; live provider smoke testing is separate.
