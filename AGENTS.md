# Notes for coding agents (Codex, Claude)

- `index.html` is the whole app: one self-contained page published as a Claude artifact (https://claude.ai/artifact/3tmkyDwhZTyf76QXjNFHT3). Keep it one file with no build step.
- Read `CODEX_REVIEW.md` for the sandbox limits (no network, `claude.use()` capabilities that may be null) and the data paths that must never change.
- Saved data lives in the artifact's database, not in this repo. Renaming `golf/profile`, `sessions`, or the `games` keys would orphan Rowan's history.
- Log what you changed in CHANGES.md. Claude republishes the live artifact from `main`.
