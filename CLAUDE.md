# CLAUDE.md: notes for working on air-project

## What this is

An interactive mockup (static site, no build) of a gadget for an **en-route (ACC) controller's
secondary screen**. In a separate team project, colleagues are using speech-to-text and trained
LLMs to transcribe ATC audio (R/T and phone) live and to recognise callsigns and clearances. This
mockup is the owner's way of showing the team **how the result should be presented to the ATCO**:
a live transcript where wrong readbacks, missed hearbacks and context errors are highlighted.
The scenarios are scripted and nothing is actually recognised.

Live: https://kitpaddle.github.io/air-project/ (GitHub Pages, `main` branch root).
Repo: kitpaddle/air-project (public). Push straight to `main` with no PR.

## Design decisions (owner's, keep them unless asked)

- The gadget is one window among others (weather, departure/transfer lists) on the screen next to
  the radar, so the mock screen shows traffic, transfer and weather lists with the **transcript panel
  below them**.
- One line per transmission: `RX` (pilot) / `TX` (controller) / `PH` (phone), the `HH:MM:SS` when the
  transmission started, then the text **streaming word by word**, **1.5 s** behind the speech
  (the owner prefers word by word as long as the delay stays under about 2 s).
- **4 rows** by default, **newest at the bottom**. Older lines dim, and the oldest fades/collapses out
  as new ones arrive. **HIST** grows the panel to the **last 10** rows.
- **Calm by default** to avoid alarm fatigue: no colour unless something is wrong. Levels: info
  (blue, never an alert), caution (amber), warning (red, rare: wrong aircraft, uncorrected wrong
  readback). Recognised items are **not** underlined; only problem words are.
- The system **knows the context** (flight plans, next-sector frequencies, published arrivals, phone
  coordination), so it can flag the controller's own transmissions too. The owner's example: clearing
  the NORTEL5Q arrival when only NORTEL6Q exists.
- There is no display-options panel: these settings were decided on 2026-12-08 and are fixed in
  `DISPLAY` in `js/app.js`. The only user toggles are playback speed and **Voice** (read-aloud, next to
  the playback buttons).
- Pinning of open items was removed so the panel stays 4 rows. The "N OPEN" counter in the panel
  header covers items that have scrolled away.

## Code map

- `js/context.js`: sector context. **All data is fictitious** (repo is public). The arrival names
  besides NORTEL6Q, the sector numbers and the frequencies were invented.
- `js/scenarios.js`: the scenarios. The format and text markup are documented at the top of the file
  (`[callsign]`, `{element}`, `{element|issueId}`, `~lowconf~`, issues with `when`/`at`/`escalate`/`resolvedBy`).
- `js/engine.js`: pure functions. Everything shown is computed from scenario time `T`, so play, step
  and scrub all work the same way.
- `js/app.js`: rendering. Transcript rows use keyed reconcile so DOM nodes persist, which is what
  makes the fade/collapse animations possible.
- `tools/validate.js`: run after editing scenarios (`node tools/validate.js`).
- `tools/serve.js`: local preview with auto-reload (`npm start`, http://localhost:8080).

## Workflow

- Work locally with `node tools/serve.js` running, then commit and push to `main` (Pages updates in
  about a minute).
- Quick visual check without installing anything: headless Edge with
  `--screenshot` on `file:///.../index.html#<scenario>@<seconds>` (the hash opens a paused moment).
  Use the **file://** URL, not localhost: the auto-reload EventSource makes `--virtual-time-budget` hang.

## Open questions / likely next steps

See "Open questions for the team" in README.md (how long corrected items stay visible, what
acknowledging should do, whether the open counter is enough, radar-label marking, sound).
