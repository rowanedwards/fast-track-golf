# Notes for coding agents (Codex, Claude)

- `index.html` is the whole app: one page (plus the body tracker in mp/) published as a Claude artifact (https://claude.ai/artifact/3tmkyDwhZTyf76QXjNFHT3). Keep it one HTML file with no build step.
- Read `CODEX_REVIEW.md` for the sandbox limits (no network, `claude.use()` capabilities that may be null) and the data paths that must never change.
- Saved data lives in the artifact's database, not in this repo. Renaming `golf/profile`, `sessions`, or the `games` keys would orphan Rowan's history.
- Log what you changed in CHANGES.md. Claude republishes the live artifact from `main`.
- `mp/` holds Google MediaPipe Pose (tasks-vision 1.3.0, Apache 2.0, see mp/LICENSE.txt), served with the page so body tracking works offline in the sandbox. The model is stored as base64 text (`pose_full.b64.txt`) because artifacts can't serve `.task` files. Don't move or rename these files.
- `live.html` + `coach.mjs` are the live camera coach, hosted as a normal web page (not the artifact, which blocks the camera). `coach.mjs` is pure logic: swing detection and cue rules, testable in node.
