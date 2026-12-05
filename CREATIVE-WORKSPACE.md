# Creative workspace — 2026-12-05

Member routes: `/#snippets`, `/#generate`, `/#generate/<characterId>`.

- Discovery groups gender, explicitly declared orientation, and art style separately. Unknown orientation remains unspecified. Member creation and official-character administration validate and persist orientation.
- Chat header links to a picker for 1–12 saved messages. Snippets are private, not a public feed. They store message references; current moderation and character/age access are checked on read. Conversation/account deletion cascades; hidden characters do not expose snippets.
- Image studio stores editable drafts with optimistic version checks and cancellation. Status is `draft` or `cancelled`, never queued/running/completed. No provider calls, reservations, or credit deductions occur. Connecting a provider later must require fresh user confirmation, policy checks and explicit pricing; these drafts must never auto-submit.
- APIs: GET/POST `/api/snippets`, DELETE `/api/snippets/:id`; GET/POST `/api/image-drafts`, PATCH/DELETE `/api/image-drafts/:id`. Session authentication and existing CSRF checks apply. Account export includes both collections.
- No public snippet publishing or generated-image output is implemented in this phase. Payment remains disconnected.

Validation: 142 automated tests pass; mobile browser at 390×844 verified registration, character creation with orientation, draft save/edit/cancel, snippet save/reload/delete. Reduced-height 390×480 viewport has no horizontal overflow. This is browser emulation, not a physical-device keyboard test.
