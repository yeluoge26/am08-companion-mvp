# Catalog, entry gate and chat audit — 2026-12-05

## Directory counts (public API snapshot 2026-12-05T05:28:39Z)

| Measure | Count |
| --- | ---: |
| Card Land public directory, unique IDs | 1,590 |
| Source R18 flag present (not verified explicit evidence) | 1,268 |
| No source R18 flag | 322 |
| Existing private archived role records | 258 |
| AM08 published roles / prepared prompts / greetings | 250 |
| Archived roles missing completed persona/portrait publication package | 8 |
| Source IDs not published in AM08 | 1,340 |
| Source IDs without full private archive | 1,332 |

The earlier inventory contained 1,485 IDs. It excluded 1,163 by source flag alone and 64 after content classification; those are review outcomes, not a claim of verified explicit evidence for every excluded role. The new snapshot adds 105 IDs. Do not describe the full source archive as downloaded. A source flag is a review signal only; uncertainty stays pending, never automatically public.

## Persona, relationship and RPG status

Production has 250 Card Land roles, all with prompt, structured persona fields and greeting. Staff workflow states are 29 refined and 221 draft. Preview approval and persona approval are separate workflows. The other 8 archived records do not have completed persona files. Automated generation/review is not equivalent to full editorial refinement or individual live chat verification.

Relationships are enabled for member conversations: 5 levels at 0/50/150/350/700 XP, 10 XP per successful reply, daily cap 50. Character-specific relationship state, level tone hints, anniversaries and relationship cards are wired into member chat. Guest trials do not build permanent relationship progression. RPG is narrative roleplay via persona only; there is no independent inventory, quest, combat, dice or persistent game-state engine.

## UI comparison limits

Opened Candy.ai and its chat route. In the signed-out session, the chat route redirects to home and the Chat control opens a Create Free Account form. The authenticated Candy chat composer and room layout could not be inspected; no pixel-parity claim is made.

AM08 was inspected directly: role portrait and gallery, text streaming, image draft link, video call entry, five-reply guest trial, member memory/relationship panel. Image generation remains draft-only; calls use turn-based microphone recording. These are AM08 observations, not claims that Candy has identical controls.

## Changes

- Website entry now asks for an 18+ declaration before loading catalog data or role media. Direct profile/chat links receive the same gate. Entry does not grant restricted access.
- Removed the duplicate guest-chat age form. Entry establishes the guest session; the five-reply quota is unchanged.
- Restricted role access still requires independent age-22 verification, approval and opt-in, enforced by backend role/media checks.
- Adult classification requires a confirmed evidence type, review location/reference and neutral description. Source R18 alone is rejected. Evidence is stored with reviewer and audit history.

## Self-service export/download

Run from the repository root (Python 3 standard library only):

```powershell
python scripts/cardland-audit-download.py --inventory
python scripts/cardland-audit-download.py --export-reviewed --download-reviewed
```

Default output: `data/cardland-user-export`. The first command writes IDs, names, source flags and blank evidence-review columns, not unreviewed descriptions or media. The second exports the locally available reviewed catalog/personas and downloads only its approved non-explicit media manifest. It verifies SHA-256 hashes and rejects changed upstream files. Existing private manifest files are required and are deliberately not in public GitHub. `--limit 1` provides a small real-download smoke test; `--out` changes the output directory. No publishing or model API use occurs.
