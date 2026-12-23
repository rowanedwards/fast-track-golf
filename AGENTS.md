# Notes for coding agents (Codex, Claude)

- `index.html` is the whole app: one page (plus the body tracker in mp/) published as a Claude artifact (https://claude.ai/artifact/3tmkyDwhZTyf76QXjNFHT3). No build step. The swing coach (the first screen) lives in its own files beside it, listed below; everything else stays in `index.html`.
- Read `CODEX_REVIEW.md` for the sandbox limits (no network, `claude.use()` capabilities that may be null) and the data paths that must never change.
- Saved data lives in the artifact's database, not in this repo. Renaming `golf/profile`, `sessions`, or the `games` keys would orphan Rowan's history.
- Log what you changed in CHANGES.md. Claude republishes the live artifact from `main`.
- `mp/` holds Google MediaPipe Pose (tasks-vision 1.3.0, Apache 2.0, see mp/LICENSE.txt), served with the page so body tracking works offline in the sandbox. The model is stored as base64 text (`pose_full.b64.txt`) because artifacts can't serve `.task` files. `pose_lite.b64.txt` is the lighter model for hands-free. Don't move or rename these files.
- `live.html` + `coach.mjs` are the live camera coach, hosted as a normal web page (not the artifact, which blocks the camera). `coach.mjs` is pure logic: swing detection and cue rules, testable in node.
- Swing coach files, all published with `index.html`: `swing-ui.mjs` (screens, player, storage, Claude calls), `swing-video.mjs` (reads a clip, runs the tracker), `swing-engine.mjs` (finds the swing, key positions, faults, what to draw, pro comparison), `swing-ui.css`, and `coach.mjs` (fault rules). `swing-engine.mjs` and `coach.mjs` have no DOM: run `node --test engine.test.mjs` after changing them.
- `index.html` hands the coach what it needs through `window.FTG`. The coach never touches `#view`, and `render()` never touches `#studio`, so a database update cannot interrupt a replay.
- Coach data: database collections `swings` and `pros`, with frame sheets as assets. The same records sit in IndexedDB `ftg-swings` so they open without signal. Don't rename either.
- Publish `index.html`, `coach.mjs`, `swing-ui.mjs`, `swing-video.mjs`, `swing-engine.mjs` and `swing-ui.css` together. Never commit pro footage: this repo is public, and Rowan adds pro clips privately in the app.
