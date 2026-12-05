# Digital call validation — 2026-12-05

Production: am08.one; actual two-node renderer pool and actual TRTC video, not mocked transport. Three isolated QA accounts were used, with explicitly assigned test credits. No payments or image provider were connected.

## Observed results

- Mobile-size browser (390 × 844) received live remote video at 836 × 1254, readyState 4. Two simultaneous calls used different pool nodes.
- Third user queued at position 1. Cancelling released the 240-credit hold and charged 0. Rejoining the queue and releasing the first room admitted the waiting user automatically.
- Connected calls settled at 28 seconds / 56 credits, 33 seconds / 66 credits, and 9 seconds / 18 credits. A separate speech-pipeline check settled at 15 seconds / 30 credits. Immediate hangup before a full second charged 0.
- Database verification independently recomputed charges from server readiness/stop/expiry timestamps, checked hold settlement and exactly one ledger debit for each nonzero charge. No active calls or orphaned holds remained after this batch.
- A Windows-synthesized, non-personal garden prompt passed the actual microphone-recording/transcription/chat/speech-submission pipeline. Transcription and speech submission returned 200. This does not assert a human listening assessment of synthesized audio.
- Reading another QA account's call status returns 404.

## Fixes delivered

- Call header now follows the selected maximum duration rather than always saying 120 seconds.
- Connected status shows elapsed seconds, estimated credits at the configured rate and remaining time, based on the server readiness timestamp. Final billing remains server authoritative.
- Hanging up closes media immediately and follows pending settlement before showing the final debit and released reservation; unresolved settlements are described as pending, not successful.
- A real 10-second expiry test exposed a device clock running 0.7 seconds ahead of the server. The countdown now uses a server timestamp plus monotonic elapsed time, so wall-clock skew cannot end calls early.
- Mobile hangup control remains visible in the scrolling dialog and has a minimum 44-pixel target.
- Added regression coverage for stable readiness timestamps and cross-account status isolation. Full suite: 155 tests passed.

## Limits

This is desktop Chromium at mobile viewport sizes with real RTC transport; it is not a physical iOS Safari or Android device test. The service is turn-based microphone recording, not continuous full-duplex speech. Local camera preview stays local. Image generation and payment remain disconnected.
