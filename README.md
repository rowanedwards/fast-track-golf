# Fast-track golf

Rowan's golf coaching app. One self-contained page, published as a Claude artifact:
https://claude.ai/artifact/3tmkyDwhZTyf76QXjNFHT3

- `index.html` is the whole app. The published artifact is the live version; this repo is its source.
- `CODEX_REVIEW.md` is the brief for a Codex review: platform limits, data paths that must not change, and what to check.

Saved data (profile and sessions) lives in the artifact's private database, not in this repo, so code changes never touch it as long as the db paths and field names stay the same.
