# Digital-human integration — 2026-12-04

Candy owns authentication, characters, conversation history, character memory, relationship prompts, message quota and input/output safety checks. The separate Xiaoya-compatible service only transcribes recordings and renders approved replies. Candy never calls its `/api/chat` or operator configuration endpoints.

## Current behavior

- A configured server exposes **视频通话** in a character conversation. Disabled by default.
- Consent precedes microphone access. Press to record, then press to submit (automatic stop after 20 seconds). This is turn-based conversation, not full-duplex speech or camera understanding.
- The optional camera is local preview only. Microphone clips go through server-side ASR. Saved, reviewed assistant messages are passed by message ID to TTS and the Vidu/TRTC renderer.
- Only the selected character's local `/assets/` portrait is used. Browser clients receive short-lived room credentials, never renderer/operator credentials.
- One concurrent room across this Candy instance; 120 seconds including startup, 5 attempts per user/day and 20 platform attempts/day (UTC). Failed starts count. Chat uses existing trial/membership rules; no token charge for calls yet. These caps do not provide a monetary billing ledger for ASR/TTS/Vidu.
- Ownership, CSRF, quota, format/size validation and playback deduplication are enforced. Stop waits for pending renderer commands before releasing the slot. Failed cleanup retains the lock for retry. Idle heartbeat cleanup runs every 15 seconds.
- Account deletion requires ending the current call. Navigation/hangup closes media tracks; server expiry covers abrupt disconnects. Call metadata and playback IDs are stored; audio is not saved by Candy. Upstream transcript retention remains a separate operational concern.

## Deployment

Set the three `DIGITAL_HUMAN_*` variables in `.env.example` using private server configuration. `DIGITAL_HUMAN_AUTH` is an HTTP Basic authorization header, not a browser setting. Keep the renderer HTTPS endpoint restricted to live start/status/stop, transcribe, say, interrupt and health. Block operator endpoints.

`scripts/setup-digital-human.py` provisions a separate loopback service on the authorized Xiaoya host, preserving the original service. It retains existing dedicated configuration on reruns. Credentials are generated into ignored `data/digital-human-access.json`. ASR credentials and TTS provider configuration remain private on that host. The dedicated service must have a working ASR key; copying an old original key is insufficient.

The Candy reverse proxy must allow at least 3 MB request bodies and at least 65 seconds for `/api/calls/` and call startup; retain CSRF and origin checks. Test this before enabling production. The application CSP permits the observed official TRTC SDK, scheduling, signaling and telemetry domains. Verify remote video and audio on the actual deployment network.

Rollback: set `DIGITAL_HUMAN_ENABLED=false`, end the dedicated renderer room, and restart Candy. Existing text chat remains available. Stop the dedicated renderer service if it is no longer needed.

## Verification and limitations

- 124 automated tests passed, including ownership, approved-reply-only playback, concurrent startup cancellation, failed stop locking and in-flight speech/hangup ordering.
- Mobile Chromium displayed real TRTC video at 882×1188; playback time advanced. Synthetic microphone tracks were released on hangup and failed join.
- Synthetic WAV speech passed through real ASR, Candy's mock-streaming chat, persisted messages, real TTS and Vidu. Renderer statistics confirmed 92,640 audio bytes / 1.93 seconds sent. A separate live-model text smoke test also passed and recalled the transcribed name. This does not claim a human listening test or a real-model voice conversation.
- Fixed a rapid-click recording race that submitted twice and caused a TTS 429. UI prevents overlapping recording startup and reports renderer speech failures without exposing private provider errors.
- Physical iOS/Android permission, Bluetooth, autoplay and network handover tests remain outstanding. No claim of production-scale concurrency, voice-clone rights or commercial readiness.
- At verification time am08.one health returned 200, but the previously configured deployment host's SSH endpoint timed out from both local and Xiaoya networks. This release was **not deployed to am08.one**; production activation is pending reachable SSH and reverse-proxy checks.

## Upstream boundaries

The separately installed renderer comes from [cyber-xiaoya-live](https://github.com/cyber-xiaoya/cyber-xiaoya-live). Its source carries AGPL-3.0 and its `NOTICE` excludes specified media, voice, persona and brand assets. This repository contains the original Candy adapter and UI, not a copy of those assets or upstream source. The dedicated installation retains upstream LICENSE/NOTICE. Do not treat source licensing as permission to redistribute excluded assets; review applicable source-availability obligations before wider release.
