# 6 December 2026, skeleton tracking (Claude)
- Added body tracking with Google MediaPipe Pose, running on the phone inside the app (files in mp/).
- New Setup check on the Swing tab: take or pick a photo at address (face on or down the line, driver/iron/wedge). The app draws your skeleton and measures stance width, shoulder tilt, head position, ball position (tap the ball), spine tilt, knee flex, arm hang and balance against typical guide ranges, with a fix for each one out of range. Save a setup as your reference and later checks show the difference. Can also run on a frame from a swing video, and send the photo to Claude for one priority.
- Swing frames: new "Track my skeleton" draws the skeleton on all 8 frames and measures head movement, hip sway and spine tilt change through the swing. These numbers go into Claude's swing analysis and are saved with the session.
- Fixed: "Read sim screenshot" button text was invisible.

# 6 December 2026, reliability fixes (Codex)

The private browser version for Monday is at https://scratch-handicap.rowanledwards.chatgpt.site. It stores sessions in the browser used to open that link. The Claude artifact has its own history and supplies AI coaching, screenshot reading and frame storage when those capabilities are granted. Republish index.html from main in Claude to apply these changes to that artifact.

- Protected an unfinished draft when starting another session or attaching swing frames across days. Manual log entries now survive reload. Finishing yesterday's draft no longer counts the overnight hours, and saving clears the session timers.
- Kept the phone copy of local sessions until their cloud import succeeds and surfaced storage failures. Cloud saves and deletes now wait for the database before changing the session list.
- Kept delayed coaching and screenshot results associated with the requested session.
- Prevented auto frame capture from waiting indefinitely on a seek, including at the beginning of a clip. Released old frame URLs when switching clips.
- Enlarged small buttons, enabled phone safe-area insets and recognised a zero handicap in the profile.
- Rejected negative proximity, corrected the right-handed club-path description, escaped displayed game values and units, and clarified where sessions are stored.

Browser check using synthetic shots: logged all 14 baseline approaches and 10 drives, saved, reloaded Progress, and verified 11.5 m average approach proximity, 200 m driver carry and 6/10 fairways. Physical iPhone HEVC playback and signed-in Claude capabilities still require device and artifact verification. External review of the published Claude artifact was unavailable.
