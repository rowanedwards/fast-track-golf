# Mobile app review · 6 December 2026

## Changes

- Starting another session or attaching a swing now opens an older unfinished entry for review. Manual log entries, edits to saved history, pending shot inputs and running timers survive a reload. Log offers a way back to the active draft. Completing or deleting it clears its timers.
- Device-only saves, edits and deletions now have a persistent queue separate from the last server snapshot. Writes to the same document run in order. Legacy device-only entries migrate on the first server snapshot. Profile loading preserves fields typed during startup. The app reports device storage errors and checks session size before saving.
- Late coaching and screenshot replies stay with their original entry. Swing analysis is invalidated when frames, club or camera details change. If Claude accepts fewer images than were captured, the analysis samples across the swing.
- Video capture waits for seeking and decoded frame data, handles the first frame without a seek event, bounds both decoding and JPEG encoding waits, and preserves existing frames when a batch fails. Scrubbing resumes at the previous position. Replaced image URLs are released. The step controls show their actual time increment, and attachment reports how many images were stored.
- Shot entry accepts the keyboard Done/Enter key, keeps typed numbers through a redraw, and validates shot distances and short-game counts. Small controls have larger touch targets. The layout accounts for the iPhone safe area.
- New sessions remember the distance and speed units used at the bay. Screenshot imports convert recognised units and leave unreadable units blank. Driver trends convert carry to the current display unit. Coaching receives the session units and the corrected club-path sign convention.
- Progress uses complete approach tests for baseline reminders and nine-shot trends, excludes future sessions from weekly reviews, and frees chart observers when leaving a view. A zero handicap counts as a completed profile field.
- Escaped stored target, carry and unit values before rendering them. Unknown tab and session names fall back safely. Priority inputs keep their text during redraws. Speed-stick work is optional and depends on equipment and the injury field. Coaching prompts ask Claude to respect reported restrictions and uncertain measurements.

## Verification and limits

Tested with mobile Chromium at 320, 375 and 390 CSS pixels. Covered session start, shot entry, reload, finish, edit, save, deletion, navigation, and an older unfinished entry. A real two-second video produced eight visually distinct captures, followed by removal, manual capture and attaching notes without asset storage.

With simulated Claude and database capabilities, verified delayed coaching after switching entries, imperial screenshot conversion, profile inputs during snapshots, and reconciliation of offline edits, deletes and legacy entries. The original database paths, game keys and coaching principles are preserved.

Physical iPhone slow-motion HEVC decoding and the hosted Claude database, image upload and inference still need a live check. Older sessions did not store their units. For those entries, charts use the profile units and coaching labels the historical units as unknown. The source retains the existing 500-session cloud history limit.
