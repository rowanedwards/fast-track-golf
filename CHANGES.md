# 25 December 2026, chipping coach (Claude, at Rowan's request)
- A fourth club, Chip. Film one from the front, get one thing to fix and one drill, then 3 good chips out of 4 and it is fixed. It is separate from the full swing problem.
- Six problems: leaning back at the start, feet too wide, ball too far forward, hips sliding back, falling back at the hit, lead arm folding after it. Each has a drill and a video, matched by reading the coach's words. Nobody has watched the footage.
- Left out on purpose: standing up and a longer back swing than through swing, because good coaches teach both. The club, its face and where it meets the ground cannot be seen.
- A chip filmed with another club picked, or a full swing filmed as a chip, is refused with a message saying what to pick.
- No pro comparison, hands-free or ball flight for chips.
- Not checked on a real chip: none could be found. Tested on simulated chips and on six clips cut from tour full swings into chip-shaped motion. The limits come from coaching advice and need tuning on Rowan's own chips.

# 25 December 2026, every drill matches its video (Claude, at Rowan's request)
- The 16 videos labelled "A coach on this problem" were read word for word. One already matched, the rest had their drill rewritten to what the coach teaches or got a better video. Links start where the drill starts.
- Two drills carry a warning (`warn`): a sore knee, and never hitting a ball while standing on the Frisbee. Chair or wall instead of a bag that can tip.
- Four drills have no video, each a second drill behind one that has. Nobody has watched the footage, only read the words.

# 25 December 2026, X Golf numbers and tuning (Claude, at Rowan's request)
- One card on the Coach screen, "At X Golf?": pick photos of the sim screen, check the shots Claude read, save. Repeated shots are skipped, impossible numbers are left blank, a missing club is asked for once.
- "Is it helping?" compares ball flight before and after a swing problem went away: same club only, at least 6 shots each side, and only a gap of more than 2.2 standard errors is called a change (`flight.mjs`). Which number each problem should move (`MOVES`) is coaching logic, not a study. It is a before and after, so it cannot prove the cause.
- Claude's swing check also gets the club averages, as support only.
- `tune.mjs` reports how the fault limits fit Rowan's own swings once 10 or more are saved. It changes nothing: limits stay based on tour players.
- Not checked: a real X Golf photo, and Claude's real reading of one (mocked in tests).

# 25 December 2026, fixes from the Codex and Grok review (Claude, at Rowan's request)
- Fixed problems no longer come back after clean swings. A problem both camera angles can show follows the angle being filmed. Choosing a different problem changes the card and the replay too.
- Saving: a swing is stored in one go, or he is told. Changes and deletes made without signal are kept (`dirty`, `gone`) and sent on reconnect or next open. Records are updated in place by `receive`. Fix taps and games compare contents, not counts, and listen for the other device.
- A failed pro clip stays that pro's clip on retry. Cancel while saving saves nothing. A late Claude answer cannot revive a deleted swing. Hands-free stops the camera if he leaves while it starts.
- A frame the phone could not fetch in time is left out, never measured. The gap to scratch only counts finished sim tests.
- Drills: rolled towel instead of a golf ball under the foot, club-to-wall finish drill removed, own drill for bending over too far.
- The head counts half when a body fault shows in the same swing. Coaching opinion, not a study. It changed nothing on the 14 test clips.
- Not done: hiding Film until the drill is ticked, and the other `LEADS_TO` changes Grok suggested (opinion, no clips to test them on).

# 25 December 2026, fixes from the first review (Claude, at Rowan's request)
- A clip chosen while the screen redrew was silently lost. The file pickers now live outside the redrawn screen.
- Two devices: each swing carries `updated`, the newer copy wins, and an unsent local change is sent again.
- Losing sight of the golfer after the strike is no longer called losing balance. Stance is judged and drawn from the same shoulder width. The meter always agrees with the verdict.
- `sided` only changes "lead" and "trail" in front of a body part. One handedness setting, in the profile. Drill ticks start again after another miss.
- Simpler: one game to "Play this today", pro comparison offered only once there is a clip, tab bar hidden while watching a swing, plainer practice wording.

# 25 December 2026, simple enough for a junior (Claude, at Rowan's request)
- Three tabs instead of five: Coach, Practice, More. Plan, Log, Progress and Me are unchanged, under More.
- One thing at a time. Home shows the problem, three good swings to collect, and the next step in red. After a swing there is one problem, a green to red meter, one thing to try and one button. Numbers, other faults, corrections and deleting sit under "More about this swing"; phase, speed and skeleton buttons under "•••".
- Plain words everywhere, and left and right instead of lead and trail (`sided`), from the way he swings on video or the setting in More. Drill steps were reworded, not changed.
- Diagnosis now looks for the cause: `diagnose` weighs how bad and how often each fault is over the last four swings, plus half of what it is likely setting off (`LEADS_TO`, ordinary coaching logic, not a study). Claude also gets the recent history and that map.

# 25 December 2026, coach videos, practice games, gap to scratch (Claude, at Rowan's request)
- Drills moved to `drills.mjs` and rebuilt from named coaches' videos, one link per drill instead of a YouTube search. The button says "Watch this drill" only where the steps were checked against the coach's words; otherwise "A coach on this problem". Nobody has watched the footage itself.
- Fixed: "Lead foot back" pulled the trail foot back (now "Trail foot back"); the sway drill now guards the lead hip; tempo aim reads 3 to 4 : 1.
- Left out the medicine ball drill (not safe in a bay). The wall finish drill comes second, with a warning about the sim screen.
- Six scored practice games with a best score (`scratch.mjs`, saved in db doc `golf/games`): Random nine, Wedge ladder, Fairway ten, Putting gate, 6-5-4-3 putting, Shoot 21.
- "Your gap to scratch": rounds and sim distances against Shot Scope averages, furthest from scratch first, with the game that works on it. Rounds have a new three-putts field (`tp`).

# 25 December 2026, face on first (Claude, at Rowan's request)
- Rowan usually only has room to film face on, so that angle now carries the whole app and it never asks for the other one. The practice sessions and the camera pickers now start with face on too. Each camera angle keeps its own current problem, so filming only one never gets stuck.
- Tested on 13 real face-on clips (11 tour swings, 2 amateurs) with the real tracker. Before: one was not found, one was badly mistimed, the strike was often early, and nearly every tour stance was called too wide. After: all 13 found, and the strike frame checks out by eye. A 14th, with a caddie right behind the player, still fails and now says why.
- The ball is found by what vanished from the ground between the backswing and the finish. It times the strike and gives ball position.
- New face-on problems: ball too far back or forward, leaning at the target at the top, chest over the ball at the strike, chicken wing, lead leg stays bent. Dropped "lead arm folds at the top": the tracker cannot see it (tour players measured 46 to 136 degrees).
- Face-on limits were reset to sit just outside those 11 tour swings. They were tuned on the same clips, so they still need Rowan's own swings.
- With two people in the picture it follows the one who swings.

# 25 December 2026, find it, drill it, prove it is fixed (Claude, at Rowan's request)
- The coach now works on one problem at a time. The first swing picks it (Claude's choice when it matches something measured, otherwise the biggest measured fault), and it stays the problem across swings, days and devices until video shows it is gone.
- Each problem has a drill screen: gear, three steps, the feel, three sets to tap off, a link to search for a video of the drill, then the check swing with the camera angle that can show that problem. Swing faults have a second drill that comes out after five misses without getting closer.
- Fixed means clean in 3 of the last 4 swings that could show it. A swing from the wrong angle, or with that part hidden, never counts. Then the next problem starts. Fixed problems are watched: a clean swing on another day marks it as holding, two misses in three bring it back.
- He can pick a different problem or put one aside for two weeks. The Plan tab priority follows the coach unless it was typed in, or set from ball data.
- Not yet checked: a real iPhone, a real face-on video, Claude's live answers, and whether the limits suit Rowan's own swing.

# 23 December 2026, swing coach rebuilt around the replay (Claude, at Rowan's request)
- New first screen: Film or Upload, one swing in, then the replay with the skeleton, one fix, a drill and anything else worth a look. No camera angle or key position to pick: the app works both out.
- The replay is cut to the golfer and marks the problem on the body: red joints, a green line or ring where they should be. It pauses there. Tap any tip to jump to it. Slow motion, scrubbing, key positions, hand path.
- Compare with a pro: tap a pro to see both swings side by side, matched position by position, or lay their skeleton over yours. Lists the biggest measured differences. Pro clips are added once from a video and kept. Any swing of your own can be saved as your best and compared too.
- Hands-free: the page's camera watches, spots the swing, speaks a cue, shows the replay, then goes back to watching. Needs a browser that gives the page the camera. The Claude phone app does not, so it says so and points to Film.
- Fixed: Quick check took the highest hands in the clip as the top of the swing. On a real down-the-line clip that was the finish, so "Top", "Delivery", "Impact" and its numbers were wrong. The new engine looks for the strike between two high points. Quick check itself is no longer the way in; it remains under Plan, More tools.
- The tracker model is kept on the phone after the first load, uses the graphics chip when it can, and a failure now shows its reason and still gives a replay.
- `coach.mjs`: "weight stays back" now triggers under about 4 cm of hip movement towards the target at impact (was 1.5 cm). Published tour averages are about 12 cm with irons.
- Not yet checked: a real iPhone, a real face-on video (face-on rules are tested with simulated swings), Claude's live answers in the new screens.

# Five-shot strike review
- Import one continuous recording or five individual clips. Mark Solid, Thin or Heavy for all five on the same screen. Compare estimated skeleton positions, carry one cue into the next set and check the 7-iron ball-position example.

# Five-shot practice
- Open straight into face-on filming with a 7-iron. Record or choose one clip per shot, optionally add a grip photo, and review one cue after five shots. Keep the cue for the next set.
- Store the current set on this device. Existing training tools and session history remain accessible under More training tools.

# 9 December 2026, first filmed session (Claude)
- New session type "First filmed session", suggested until a session is saved: camera setup, a test clip, 10 shots with a 7-iron, face on clips, then coaching. Photos of the sim screen are read straight into the session from the Today tab (game key `seven`, shots stored in `shots[]`), with average carry and spreads shown live. A "hire clubs" tick box is passed to the coach.
- Quick check now falls back to evenly spaced frames for Claude if the body tracker cannot load on the device.

# 6 December 2026, pro model for setup (Claude, at Rowan's request)
- Setup check and Quick check now judge address against a tour-style model per club (stance, shoulder tilt, head, ball position, spine, knees, arm hang), with a fix for each miss. Rowan's point: comparing only with his own reference reinforces existing faults. The saved reference stays as a second line. Please keep the MODEL ranges; tune the numbers rather than removing them.

# 6 December 2026, quick swing check (Claude)
- New Quick check on the Swing tab, built for use between balls: pick the clip you just filmed and the app scans it, finds address, takeaway, top, delivery, impact and finish from the skeleton, measures head movement, hip sway, spine angle change and tempo, checks the address setup, then asks Claude for one fix, one outside cue and one rehearsal. One tap saves it to today's session or makes it the priority.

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

## Address and swing coaching

Integrated the setup and swing tracker with offline sessions and prior reliability fixes. Setup gives clubface-first alignment and two repeatable filming positions. Tracking uses camera-plane measurements and your own reference. Wrong-view photos prompt a retake. No foot-pressure estimates or generic pass/fail posture grades. Frame displacement uses first-frame torso length, with low-visibility frames omitted. Prior sessions retain their original unit labels. The new five-shot address test saves the club, target, cue and before/after counts and includes the result in session coaching.

Filming and alignment references: [Titleist filming guide](https://www.titleist.com.au/teamtitleist/team-titleist/f/golf-tips/54984/online-golf-instruction-how-to-film-your-swing/296716) and [Titleist aim and alignment](https://www.titleist.com/learning-lab/performance/full-swing-aim-and-alignment-in-golf).

## 10 Dec 2026 (Claude): live camera coach
- New `live.html` + `coach.mjs`: opens the phone camera, draws the skeleton live, detects each full swing (address pause, top, strike, finish), then speaks one cue and shows a slow replay. One focus at a time until it is fixed. Rules only, no Claude call, works offline once loaded.
- Needs a normal HTTPS site (GitHub Pages). It cannot run inside the Claude artifact because the artifact viewer blocks the camera. `index.html` is untouched.
- `mp/pose_full.task` and `mp/pose_lite.task` are binary models for the live page (lite is the automatic fallback under about 11 fps).
- Tested in headless Chromium with a fake camera (real tracker on a still person) and simulated swings. Not yet tested on an iPhone or on a real swing; thresholds in `coach.mjs` will need tuning from real footage.
