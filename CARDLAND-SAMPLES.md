# card.land sample review — 2026-12-05

Thirty non-explicit drafts are staged privately, not published as member characters. Backend page: `/admin/#admin/imports`. Source portraits and content live under private `DATA_DIR/cardland-preview`; they are not included in this public code repository or ordinary code release archives.

Source inspection used the site's public directory and character-detail endpoints. In the inspected `male_all` pairing filter the directory reported 1,193 entries; this is a filtered count, **not a verified site-wide total**. Six hundred directory entries were screened for this sample batch; R18-marked entries and explicit/underage-risk descriptions were excluded. The first automated screen produced 86 candidates, then 30 were selected. Portraits were inspected as a contact sheet. This is sample selection, not a complete source audit or a promise to import all source content.

Public detail provides summary, tags, gender, intended player gender, source R18 flag, artwork and greeting. It does not expose the full private persona. Samples therefore contain the original summary plus separately identified creative additions. Full sample prompts include the summary as untrusted character data, background, motivation/personality, bespoke speaking directions and five relationship-level hints. Generated facts and samples still require operator review; source scripts and HTML are never executed.

The batch has 16 single-character cards, 2 ensemble cards, 10 world cards and 2 pet cards. Source gender: 16 female, 1 male, 13 other. Visual styles: 12 Anime, 3 Realistic, 11 Illustration, 4 Other. Orientation is unspecified throughout because the selected material does not establish it reliably. Intended audience is separate from orientation. This is not a balanced gender catalog; later batches can correct coverage without inventing identities.

Each draft has a distinct greeting and speaking-direction text. Background/personality lexical comparison found no near duplicates; this is not proof of semantic uniqueness. Speaking directions and role types were additionally edited individually. Example conversations are generated editorial examples, **not 30 completed live chat sessions**.

`scripts/refine-cardland-samples.py` resumes missing private drafts only (two requests at a time), records model/token usage and does not mark anything reviewed. `scripts/upload-cardland-preview.py` uploads only preview JSON and the 30 associated images, applies private ownership/modes, and retains the previous upload for rollback.

Reviewers and operations can record `approved_sample` or `needs_revision`, with reason, version check and audit. Approval only records a sample decision; it does not publish content, grant age access or enable a digital-human portrait. Public users cannot access the JSON or portrait URLs. All cards remain pending classification until reviewed for release.
