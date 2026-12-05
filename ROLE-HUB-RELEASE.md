# Role hub and full-catalog previews — 2026-12-05

## Completed scope

- 250 currently published characters have distinct editorial previews, four messages each (1,000 messages). The existing 30 examples were preserved and 220 added using the current production descriptions/personas. New text underwent a separate model review, structural validation, exact duplicate checks and editorial spot checks. Five previews were revised to remove ungrounded health claims or clarify fictional interfaces. Publication still requires the staff review API and live safety rules.
- Titles and opening assistant replies are unique across the 250 characters. Four-character shingle comparisons are a diagnostic for near-duplicates, not proof of literary quality. The versioned seed file contains only approved examples; private generation/review evidence stays under `data/previews-expansion`.
- One source synopsis included an unrelated explicit body-state template. A narrowly scoped migration removes that appended template and its verbatim legacy prompt copy, retaining the non-explicit character story. The raw private import archive is unchanged.
- Character pages now have **About / Snippets / Comments / Gallery / Image studio / My conversations**. Mobile tabs use two visible rows instead of clipping the final tabs.
- Header, sidebar and mobile chat links all enter the signed-out conversation hub. Existing guest chats can be resumed or deleted. Deletion removes history but does not restore the five-reply quota. Registered and guest histories remain separate and this is disclosed.
- Image studio can be viewed without login. Saving account drafts requires login. No provider calls, charges, payment or image-generation simulation were added.
- Comments can be read without login. Members can submit, view their review outcome, and remove their own comments. New comments are pending and invisible publicly until a reviewer approves them. Reports use the existing moderation/appeal workflow; hidden or deleted comments cannot be republished around a block. Public payloads omit email and internal member IDs.
- `/admin/#admin/comments` provides a paginated review queue and history. Reviewers have `comments.review`; operations can read only. `/admin/#admin/previews` now supports server pagination, name search and status filters for the expanded catalog.

## Comparison with observed card.land UI

Reference inspected on 2026-12-05: [card.land](https://card.land/), public navigation and a non-explicit character profile.

| Area | Reference observed | AM08 after this release |
| --- | --- | --- |
| Character profile | About / snippets / comments in a profile panel | Dedicated role page with the same content separation, plus gallery, draft studio and role-specific conversations |
| Navigation | Square / messages / creation / account | Discovery, public snippets, image studio, character creation and guest/member conversations |
| Signed-out chat | Reference presents sign-in calls to action | AM08 intentionally provides five successful guest replies, per the user's requirement |
| Comments | Public comment area | Public reads, member submissions, review queue, deletion, reporting and audit; no fabricated comments/counts |
| Group/game categories | Group chat and game tabs visible in the reference | Not implemented by this release; a single-character roleplay card is not a multiplayer game |
| Image generation / payment | Availability and transaction flows not exercised during this inspection | Draft-only image workflow; providers and payment remain disconnected as requested |

This is a functional content/navigation alignment, not a claim of pixel-identical reproduction or complete feature parity. Native apps, community-scale ranking, group chat and games remain outside this change.

## Verification

- Automated suite: 153 tests, including comment visibility, permissions, reports, deletion, guest history privacy and quota persistence, alongside previous billing/moderation/age-access checks.
- Browser QA: signed-out `/#chat`, role tabs, guest send/resume/list, pending member comment, admin approval and public read; 390×844 mobile layout and responsive tab visibility. This does not substitute for a physical-device keyboard test.
- Local batch publication verifies every public preview against its reviewed seed content. Production publication repeats the content comparison and safety checks through authenticated review APIs.
