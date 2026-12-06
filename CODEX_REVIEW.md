# Codex review brief: Fast-track golf app

Review `index.html` in this folder and improve it. Edit the file in place, then list every change in a short CHANGES.md.

## What the app is
A single-file phone web app for one golfer (Rowan) training toward a scratch handicap at an X-Golf simulator bay. It is published as a claude.ai artifact, so it runs in a sandboxed iframe with these rules:
- No network: fetch to other hosts is blocked. Scripts and fonts only from cdnjs, jsdelivr, unpkg, Google Fonts.
- alert, confirm, prompt, downloads, camera and service workers do not work. File inputs do.
- Platform features come from `await claude.use(name)`, which may resolve null:
  - `db`: Firestore-like store. `db.doc('golf/profile')`, `db.collection('sessions')`. Docs at most 256 KiB. One write at a time per doc.
  - `sample`: asks Claude. `sample.json(prompt, {images: Blob[], modelTier, cache})`. Rejects with `{code, message}`.
  - `assets`: `assets.upload(blob)` returns `{id}`; served at `/_blob/<id>`.
- Must keep working when every capability is null (falls back to localStorage).

## Do not change
- The db paths and field names (`golf/profile`, `sessions/<id>`, `games` keys `base-app`, `base-drv`, `nine`, `driver`, `short`, `round`). Rowan's saved data depends on them.
- The coaching principles in `COACH_RULES`.

## Look for
1. Bugs: state lost on re-render, races between the db snapshot and edits in progress, draft handling across days, the delete flow, timers.
2. Mobile Safari: the video frame grab (seek, canvas draw, toBlob) on iPhone slow-mo HEVC clips, input zoom, the bottom bar and safe areas.
3. Usability at the sim bay: one-handed use, big targets, fewest taps to log a shot.
4. Security: any value from db, Claude or a file must be escaped before it goes into HTML.
5. Anything in the coaching flow that would give poor or unsafe advice.

Keep the app in index.html. The only other files are the vendored body tracker in mp/, which must stay as they are. Report bugs you found even if you did not fix them.
