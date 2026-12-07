# AIR: live transcript & readback assistant (mockup)

An interactive mockup of a small gadget for an en-route (ACC) controller's secondary screen.
Speech recognition and a language model transcribe the frequency (and phone lines) live. The gadget
shows the last few transmissions and quietly highlights readback errors, missed hearbacks and
clearances that do not fit the context (flight plan, published routes, coordination).

The scenarios are scripted. No speech recognition runs here: the point is to discuss **how** the
information should be presented to the ATCO.

**Live:** https://kitpaddle.github.io/air-project/

## Using it

- Pick a scenario at the top and press **Space** or ▶. **← / →** step between moments, **R** restarts,
  **E** opens the full history.
- Hover a line to see which lines belong together (clearance ↔ readback ↔ correction).
  Hover a highlight or status label for details.
- Click a caution/warning label to acknowledge it.
- Display options (right panel) are for comparing designs: word-by-word vs. whole transmission,
  delay, 3 or 4 rows, newest line at top or bottom, fading, pinning, read-aloud.
- Link straight to a moment: `index.html#wrong-level@20` opens that scenario paused at 20 s.

## Design principles so far

- One line per transmission: `TX`/`RX`/`PH`, start time `HH:MM:SS`, text streaming in word by word.
- Calm by default: no colour unless something is wrong. Three levels: **info** (blue, never an alert),
  **caution** (amber), **warning** (red, rare: wrong aircraft, uncorrected wrong readback).
- The error is marked on the words themselves, and the status label sits at the end of the line.
  Related lines get a small linked dot.
- Context matters: the system knows flight plans, next-sector frequencies, published arrivals and
  what was agreed on the phone, so it can flag the controller's own transmissions as well.

## Files

| Path | What |
|---|---|
| `index.html`, `css/style.css` | Page and styling |
| `js/context.js` | Sector context: traffic, next sectors, arrivals, weather (all fictitious) |
| `js/scenarios.js` | The scenarios, with the data format documented at the top |
| `js/engine.js` | Timing, parsing and issue logic (no DOM) |
| `js/app.js` | Rendering and controls |
| `tools/validate.js` | Checks scenario data: `node tools/validate.js` |

## Adding a scenario

Copy one in `js/scenarios.js`, then run `node tools/validate.js` to catch broken references and
overlapping transmissions. Text markup: `[Callsign]`, `{clearance element}`, `{element|issueId}` to link
words to an issue, `~word~` for low confidence.

## Running locally

No build step. Open `index.html` in a browser, or serve the folder (`python -m http.server`).
Deployed with GitHub Pages from the `main` branch root.

## Open questions for the team

- Word by word or whole transmission? (Try both with the toggle.)
- How long should corrected items stay visible before fading to normal?
- Should acknowledging stop the escalation, or only silence it?
- Pin open items when they scroll out of the last 3–4 lines, or rely on the open-items counter?
- Should the gadget also mark flights on the radar label, or only in the lists?
- Is there a place for sound at all (for example only for warnings)?
