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
- **Voice** (next to the playback buttons, or **V**) reads the transmissions aloud with the browser's
  speech synthesis.
- Link straight to a moment: `index.html#wrong-level@20` opens that scenario paused at 20 s.
- **Design notes** (right column, click to show/hide) hold the design discussion for each scenario:
  pros, cons and risks, and open questions. The purpose and how the display helps are in the
  scenario description above it.

## Design principles so far

- **The controller will normally not interact with the panel.** Nothing has to be acknowledged or
  clicked, so every marking must clear itself (for example when the correction is heard on frequency).
  The only interaction is the optional **HIST** for looking further back.
- The secondary screen has the sector traffic list (with next sector and frequency) and weather on the
  left, and the **phone transcript** (5 rows) above the **R/T transcript** (8 rows) on the right. Newest
  line at the bottom and slightly brighter than the rest; the oldest slides out as a new one arrives.
  **HIST** grows a panel (phone 10, R/T 16 rows) and lets you scroll back through its whole history.
- **The transcripts are stand-alone.** They read flight, flight plan and label data from the other
  systems but never write back: every marking, caution and warning is shown only in the transcripts.
- **The system compares, it does not fill in.** The controller enters clearances in the flight's label
  (CFL/XFL in the traffic list, simulated here). The AI checks what was said against what was entered,
  like today's Mode S check that flags when the controller's input differs from what the pilot has set.
- One line per transmission: `TX`/`RX`/`PH`, start time `HH:MM:SS`, then the text streaming in word
  by word about **1.5 s** behind the speech.
- Calm by default: no colour unless something is wrong. Three levels: **info** (blue, never an alert),
  **caution** (amber), **warning** (red, rare: wrong aircraft, uncorrected wrong readback).
- How issues go away, since nobody acknowledges them: **corrected** when the fix is heard on frequency.
  Otherwise **cautions fade to neutral after 2 minutes**, and **warnings never fade** (provisional,
  to be revisited).
- Unclear audio: uncertain words are shown in italics with a dotted blue underline, words not understood
  at all are shown as a `?` box, and a readback that cannot be verified gives the clearance a blue `?`
  instead of a ✓. None of these count as alerts.
- The error is marked on the words themselves, and the status label sits at the end of the line.
  Related lines get a small linked dot.
- Context matters: the system knows flight plans, next-sector frequencies, published arrivals and
  what was agreed on the phone, so it can flag the controller's own transmissions as well.

## Files

| Path | What |
|---|---|
| `index.html`, `css/style.css` | Page and styling |
| `js/context.js` | Sector context: traffic, next sectors, arrivals, weather (all fictitious) |
| `js/history.js` | Earlier, uneventful exchanges that pre-fill the transcripts at the start of a scenario |
| `js/scenarios.js` | The scenarios, with the data format documented at the top |
| `js/engine.js` | Timing, parsing and issue logic (no DOM) |
| `js/app.js` | Rendering and controls |
| `tools/validate.js` | Checks scenario data: `node tools/validate.js` |
| `tools/serve.js` | Local preview server with auto-reload: `node tools/serve.js` |

## Adding a scenario

Copy one in `js/scenarios.js`, then run `node tools/validate.js` to catch broken references and
overlapping transmissions. Text markup: `[Callsign]`, `{clearance element}`, `{element|issueId}` to link
words to an issue, `~word~` for low confidence, `~?word~` for a word not understood at all.

## Running locally

No build step. Run `node tools/serve.js` (or `npm start`) and open http://localhost:8080/. The page
reloads by itself whenever a file in the project is saved. Opening `index.html` directly also works,
without the auto-reload.

Deployed with GitHub Pages from the `main` branch root.

## Open questions for the team

- Items the system never sees resolved: cautions now time out after 2 min and warnings never do.
  Is that right? Should an item also clear when it is superseded by a new clearance, or when the
  flight leaves the frequency?
- How long should corrected items stay visible before fading to normal?
- An open item can scroll out of the 4 rows; is the flight marker in the list plus the open-items
  counter in the header enough?
- Should the gadget also mark flights on the radar label, or only in the lists?
- Is there a place for sound at all (for example only for warnings)?
