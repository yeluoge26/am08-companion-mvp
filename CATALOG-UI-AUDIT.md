# Catalog, entry gate and chat audit — 2026-12-05

## Initial directory counts (public API snapshot 2026-12-05T05:28:39Z)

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

Production has 250 Card Land roles, all with prompt, structured persona fields and greeting. Staff workflow states are 29 refined and 221 draft. Preview approval and persona approval are separate workflows. The other 8 initial archived records now have private persona drafts; this does not approve their portraits or publish them. Automated generation/review is not equivalent to full editorial refinement or individual live chat verification.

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

## Continuing private preparation

All 1,590 directory entries are staged separately from public characters at `/admin/#admin/preparation`. The initial counts above are historical, not a live completion claim. Current counts come from the preparation API and private integrity report.

After the 2026-12-05 preparation pass: 966 private source records and 966 persona drafts, 742 roles with saved media, 991 asset integrity checks passed, and 624 directory entries awaiting content review. All 1,590 entries completed the preparation triage pass with no unresolved technical request failures. This is not a full-media-completion claim: 322 temporal-review tasks, 230 visual-review tasks and 13 older media-review holds remain. Public roles remain 250. No exact duplicate background, personality, speech or greeting fields were found; human editorial review is still required.

Subsequent explicit publication request on 2026-12-05: 491 completed entries with available reviewed portraits were added, bringing the public catalogue to 741. Existing entries and operator edits were preserved. The other 225 archived drafts lack an available portrait, and 624 metadata entries still await content review. Publication does not relabel generated personas as editorially refined. The batch has an audit record and catalogue/database rollback copies. A 390px browser check verified a new profile, loaded portrait, chat entry, real guest reply and quota decrement from 5 to 4. The 156 application tests and four publication-builder tests passed.

Explicit publication tooling: `python scripts/build-prepared-release.py` stages a separate manifest; `python scripts/publish-prepared-release.py` previews counts, and `--apply` publishes the staged batch. It verifies the previous live manifest, source asset hashes, newly introduced IDs, published persona fields and server health. Never invoke publication merely to refresh private preparation.

## Evidence recheck and contextual image drafts (2026-12-05)

The next pass independently rechecked all 225 outstanding portraits and all 624 text holds. It recovered 60 original portraits and 8 text records. Five newly archived records also needed portrait rechecks; two of those passed. The 65 additional roles were published (57 carry a source R18 flag), bringing the verified live catalogue to 806. The remaining 168 archived records lack a usable portrait and 616 text records remain held. Text triage outcomes: 544 explicit-sexual, 48 sexual-coercion, 4 sexualized-minor, 20 uncertain, 8 non-explicit. These are automated evidence-based review results, not blanket judgments inferred from R18. Exact text anchors are verified against source fields and stored as offsets/hashes; portrait records include neutral observable-region explanations. No graphic quotations or unreviewed sexual media are published.

The private preparation page supports text/portrait hold filters and authenticated evidence export. Private review results remain outside public GitHub. Latest review results take precedence over historical triage while staff notes are preserved.

Chat now places gallery, contextual image drafting and an accessible video-call icon above the conversation. Desktop has a character-information sidebar; mobile uses a toggle. Image drafting reads only the current member conversation (or the same guest/character messages), masks removed content and uses the existing text model to propose a scene. Custom descriptions are optional. It neither calls an image service nor changes credits, free-chat quota or relationship XP. Model costs remain subject to platform/user budget limits. The image generation action remains disabled.

Validation: 157 application tests plus four publication-builder tests; real local guest scene used the supplied rainy Chang'an teahouse and celadon cup context without decrementing quota; member scene saved as a private draft. Desktop three-column layout and 390px mobile info/dialog interactions were checked. Physical mobile keyboard testing is not implied by viewport checks.

```powershell
python scripts/prepare-cardland-pending.py --workers 6
python scripts/refine-cardland-library.py --workers 8
python scripts/audit-cardland-preparation.py
python scripts/build-preparation-index.py
python scripts/upload-preparation.py
```

Preparation and persona generation use the configured model API. Upload requires `DEPLOY_SSH_PASSWORD` in the environment. Source flags alone never establish explicit content. Ordinary companion/story material is prepared independently; uncertain or explicit content retains human-review metadata. Audio/video needing temporal review remain separate pending tasks. No command above publishes a character.

The integrity report checks saved asset hashes/sizes, persona fields, five relationship-level hints and exact duplicate text. It does not certify semantic uniqueness, editorial approval or live-chat quality. Existing persona files are preserved; later refinement needs an explicit editorial change rather than regeneration over operator work.

Private assets and indexes live on `/data/candy-mvp/materials` in production. Incremental upload backs up changed source records, checks for concurrent changes and preserves staff review notes. Changed preparation data resets previously ready items to pending review. Private preview routes require staff import permission; anonymous requests return 401.

Production verification: contextual scene drafting used two existing guest messages without changing quota; authenticated preparation filters returned 616 text holds, 168 portrait holds and 806 published roles. Evidence export returned 1,590 entries; anonymous export returned 401. Mobile scene dialog height follows the visual viewport for keyboard resizing.


## 2026-12-05 independent voice calls and renderer verification

- Added an audio-only microphone button beside video. Push-to-talk uses existing reviewed chat replies, ASR and OmniVoice TTS; no camera, TRTC room, Vidu start or credit holds. Beta voice has no extra credit charge; ordinary chat quotas remain enforced. 120-second sessions, per-user isolation, bounded capacity/rate/response sizes, expiry, abort on hangup, and audit records.
- Tested real recorded audio → ASR → role reply → TTS → browser playback. Mobile viewport 390×844 has no horizontal overflow, hangup ends microphone tracks, and test balance remains 3600. This is browser mobile emulation, not a physical-phone acceptance test.
- Confirmed the reported forest-priest role's saved portrait matches the blue-haired elf. Real Vidu vidu-s2 session through TRTC returned 836×1254 video; five samples advanced from 346 to 415 decoded frames with different pixel hashes. Speech request accepted and no renderer speech failure reported. Exact lip-sync quality still requires human listening/viewing acceptance.
- Renderer start now returns the image submitted to Vidu; the MVP rejects mismatched/missing binding and stops startup. This checks source-image selection, not a biometric identity guarantee.
- Video UI now waits for advancing decoded frames before reporting media-ready/starting billing; a missing playable stream cancels the call. Existing 2 credits/second pricing is unchanged.
- Operator setup: run scripts/enable-voice-bridge.py and scripts/bind-renderer-avatar.py before deploying strict binding validation. Both routes stay behind existing Basic auth. Only isolated renderer processes are patched; original Xiaoya app remains unchanged.
- Real media verification used a direct QA renderer session and a browser harness for room metadata, without charging a member ledger. Billing and ownership paths are covered separately by automated call-pool tests.


## 2026-12-05 automatic speaking detection and barge-in

- Both call modes now use local AudioWorklet PCM capture, adaptive energy gating, 350 ms pre-roll, sustained voice onset, 850 ms end-of-speech silence, and 19-second maximum chunks. WAV uploads are mono 16 kHz, bounded below the existing ASR payload limit. Continuous silence is not uploaded. A ScriptProcessor fallback was exercised explicitly.
- New speech interrupts playback immediately and invalidates stale synthesized replies. A serialized latest-utterance queue prevents overlapping chat requests from dropping the next turn. Muting discards the current recording/queued turn. Manual interrupt remains available; no per-turn recording/send buttons.
- Voice playback uses the user-activated AudioContext rather than a newly created HTML audio player for every reply. Resume control handles suspended audio. Browser AEC/noise suppression plus a higher sustained onset threshold during playback mitigate echo; physical speaker/room echo is not proven by injected-stream tests.
- Local real ASR/chat/TTS tests passed two successive automatic turns and barge-in (~610 ms from the beginning of the test audio file). Muted injected speech generated no upload. Real Vidu/TRTC video also passed automatic turns and sent barge-in at ~522 ms. These timings include the test recording's initial quiet portion and are not latency guarantees.
- Real video capture: 836×1254 VP8 video plus Opus audio, 29.95 s recording; audio/video stream start timestamps differ by 9 ms. Recorded audio begins around 12.48 s, with mouth motion visible during speech. No packet loss in sampled RTC stats. These observations do not certify phoneme-level lip-sync or all devices/networks. Private review artifact: data/auto-video-sync.webm (not committed).
- Fixed landscape dialog overflow: previous 544 px dialog in a 390 px viewport now fits at 358 px and scrolls internally. Tested 390×844 and 844×390 browser viewports, microphone permission rejection, mute, hangup, background cleanup, and audio-worklet fallback. Chat completion no longer focuses the underlying textarea during a call.
- Backgrounding ends calls and releases the microphone to avoid unattended billing on mobile. Physical iOS/Android speakers, Bluetooth routes and interruption by phone calls still need device acceptance testing; no such device was attached during this run.
- All 165 automated tests passed. Local-only video configuration used for tests was restored; production video pricing stays 2 credits/second and beta voice stays free of additional credits.

- Production smoke test exposed nginx's general 128 KiB body limit on the new voice route (208531-byte WAV JSON rejected with 413). Added a dedicated 3 MiB voice-call location matching the existing video route, kept Node's 2 MiB decoded audio / 2.9 MB JSON checks, and retained the general limit. Added repeatable configuration script and corrected bootstrap configuration. Non-JSON proxy errors now show a useful message instead of a JSON parse exception.
