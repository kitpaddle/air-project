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

- **Assume the controller does not interact with the panel** (decided 2026-12-08). They have no
  time to click or acknowledge, so there is no acknowledge/"seen" state (it was built and then removed).
  Every marking must clear itself, e.g. when the correction is heard on frequency, and the number of
  alerts must stay low. The only interaction is the optional HIST button for looking further back.
- **Nothing times out** (owner, 2026-12-12; replaces the earlier provisional 2-min rule): amber and
  purple items stay until the system recognises the correction (`resolvedBy`); blue always stays.
  `TIMEOUT` in `js/engine.js` is empty; a per-issue `timeout` is still supported but unused.
- **Colour names on screen** (owner, 2026-12-12): **blue = information, purple = caution, amber =
  warning**. Colours follow severity while keeping alert fatigue low. Internal level names differ:
  `info` = blue, `notice` = purple, `caution` = amber, `warning` = red (unused and not in the legend).
  Use the owner's names in all user-facing text.
- **Unclear audio** (revised 2026-12-12): the speech-to-text gives a certainty per word. Words below
  **90 %** get a **wavy** blue underline (`~word~` or `~word%71~`; the % is a note only, not shown). **Wavy blue means
  "noteworthy, but not necessarily wrong"**: it informs the controller of something that could perhaps
  be wrong. That is why it is deliberately reused for accepted shortened readbacks ("28175",
  `{28175|=128.175}`); the owner confirmed this 2026-12-12. Text with a wavy blue underline is blue
  too (2026-12-12). Words too unclear to transcribe are
  `?` boxes (`~?word~`). **A callsign that matches no flight in the system, whether the controller
  (scenario 4) or a pilot (scenario 8) said it, looks the same** (2026-12-12): wavy blue underline on
  the callsign (issue `level: 'info', wavy: true`), blue dot, blue label
  "Callsign Warning". No suggestion of which flight was meant.
- **Blue = information and never fades** (2026-12-12): blue labels, markings and dots stay on the line
  even after the situation is cleared; info has no time-out.
- **Blocked transmissions**: whenever two stations are detected transmitting at once: an amber ▲ in the
  text at that point (`^^e1`) and an amber "Blocked Transmission" label, even if the transmission
  sounded fine. It stays until the pilot has confirmed (no time-out). The detection is expected to come from the
  controllers' radio (frequency) system, not from the speech-to-text (2026-12-13); shown only if it can.
- A readback that can't be fully understood counts as an **"Incomplete Read-Back"** (purple), like one with
  an item left out: the required items can't be confirmed and the controller decides (2026-12-13). It
  replaced the blue "RB unclear" label and the blue `?` on the clearance (that code path in `lineMarks`
  is now unused). Not a "No Read-Back", since the pilot did answer.
- **The transcripts are stand-alone** (decided 2026-12-10). The phone and R/T transcripts may READ
  anything from lists, flight plans, radar labels and other systems, but never write back or mark
  anything there. **Every marking, caution and warning is shown only in the transcripts.** The lists
  are plain context: no issue markers, no ≈ similar-callsign symbol, no highlighted STAR, no changed-value
  flash. Whether radar labels could later carry feedback from the transcript is an open question
  (scenario 1). A small fake radar with labels was considered and dropped for now.
- Mock screen layout (2026-12-10): left column (narrow) = **sector traffic list** (CS, ADES, CFL, XFL,
  STAR, NXT, FREQ; TYPE dropped; the separate transfer window was dropped earlier) above **weather**.
  Middle/right column = **phone transcript** (5 rows, lines labelled with who speaks: APP/S7, or S4 = us)
  above the **R/T transcript** (8 rows). HIST: phone 10 rows, R/T 16 rows, both scrollable.
- **The system compares, it never fills in** (decided 2026-12-09). The ACC controller enters clearances
  in the flight's label; CFL/XFL in the traffic list represent that input (simulated via `sets`). The AI
  checks what was said against what was entered and can flag a mismatch, like today's Mode S check
  that flags controller input vs the pilot's selected level. A scenario for "said ≠ entered" is a
  candidate to add.
- One line per transmission: `RX` (pilot) / `TX` (controller) / `PH` (phone), the `HH:MM:SS` when the
  transmission started, then the text **streaming word by word**, **1.5 s** behind the speech
  (the owner prefers word by word as long as the delay stays under about 2 s).
- **No highlighting of a flight's row in the traffic list when its callsign is mentioned**, in any
  scenario (removed 2026-12-09; the owner felt it added nothing). Highlighting the callsign in the
  radar label instead is an open question.
- **Two status places per line** (2026-12-10): a narrow **left column** with one small symbol, only when
  there is something to say (amber ● = line involved in an amber warning, purple ● = purple caution,
  blue ● = blue info label in the row OR a wavy blue underline in the row (owner 2026-12-12),
  grey ● = corrected amber warning). **No ○ "awaiting readback" or ✓ "readback
  OK/corrected" symbols** (removed 2026-12-12, the owner felt they added nothing): all OK is invisible.
  Exception: a **corrected amber warning or purple caution keeps its dot, in grey** (2026-12-13), so earlier issues are easy
  to find when scrolling back in HIST. **Priority** (2026-12-13): one dot per line, the strongest colour
  still active wins (amber > purple > blue; grey only when nothing is active any more). Words: each takes
  the colour of its strongest active issue (`{words|e1,e2}` allows several; an uncertain ~word~ inside an
  active amber/purple issue takes the stronger colour),
  and a corrected label is just struck through, without a ✓. On the **right**, only the highlighted label on the
  line that owns the issue. Labels are **generic categories**: "Read-Back Warning" (readback errors,
  incl. a readback by the wrong aircraft; scenarios 2 and 5), "Clearance Warning" (something in a
  clearance that is wrong against the system data, scenario 3), "Callsign Warning" (a callsign that
  does not exist in the system, scenario 4). The specifics are only in the highlighted words.
- **No hover, no tooltips on the ATCO screen** (2026-12-12): the real system won't have them, so nothing
  may appear when hovering a row, label, word or list cell; everything the controller needs must be
  visible on the line. Issue `title`/`detail` texts in the data are notes for the discussion only. (The
  HIST buttons have no title text either, as browsers show that as a tooltip.)
- **Amber everywhere, no red in use** (2026-12-10): the owner preferred amber for the wrong readback
  (scenario 2, no escalation) and for the wrong-aircraft readback (scenario 5). The warning level and
  `escalate` still exist in the engine but no scenario uses them.
- **Soft caution** (`soft: true` on an issue): light amber, dotted underline, dashed label. Currently
  unused (scenario 4 moved to blue on 2026-12-12). Was used for a
  callsign that does not exist (scenario 4).
- **No "similar callsign on frequency" hint**: the owner dropped the blue info hint; only an actual
  wrong readback is flagged.
- **Discussion bands** (2026-12-12): rows alternate between two very subtle background shades, switching
  every time the discussion changes. R/T: a line continues the discussion if it's about the same flight
  or linked to it (readback, correction); phone: one call is one discussion (new call = >4 s silence,
  or `newCall: true`). No special meaning for any line type. Counted from the start of the history, so a
  band keeps its shade while lines scroll. Computed in `prepare()` in engine.js (`ev.band`).
- **No counts in the window headers** (2026-12-12): no "N OPEN" or any other count of amber, purple or
  blue items; they accumulate over time and a growing number would only distract.
- **Number of rows matters** (owner's note): with no counter and nothing to acknowledge, an unresolved
  item is only visible while its line is on screen. Too few rows and issues scroll away before they are
  seen; too many and the window takes space and attention. Aim: cover about **45–120 s** of traffic
  (calm or busy). 8 / 5 is a starting point to evaluate.
- **8 rows (R/T) / 5 rows (phone)** by default, **newest at the bottom**. Only the newest line is slightly brighter; older
  lines all look the same (a graded fade was tried and dropped 2026-12-09). The oldest line
  collapses/slides out at the top as a new one arrives. **HIST** grows the panel (R/T 16, phone 10 rows) and makes it scrollable through the whole
  history. It follows the newest line unless the user has scrolled back.
- **Calm by default** to avoid alarm fatigue: no colour unless something is wrong. On screen: **blue
  information** (`info`: e.g. uncertain words, callsign not in system),
  **purple caution** (`notice`, added 2026-12-10: something minor is missing, e.g. an incomplete
  readback; the controller decides), **amber warning** (`caution`: a likely, more serious error).
  Red (`warning`) is unused and not shown in the legend.
  Recognised items are **not** underlined; only problem words are.
- The system **knows the context** (flight plans, next-sector frequencies, published arrivals, phone
  coordination), so it can flag the controller's own transmissions too. The owner's example: clearing
  the NORTEL5Q arrival when only NORTEL6Q exists.
- Page layout (presenter chrome, not part of the ATCO screen): the playback bar and timeline sit above
  the mock screen and are exactly as wide as it. The right column holds the scenario picker and the
  scenario explanation and design notes. The top bar has two big tabs next to the title: **DESCRIPTION** (`index.html`, the start page since
  2026-12-15) and **SCENARIOS** (`scenarios.html`). Description: what the system is, how it's displayed, what
  it checks, the note on rows, and all discussion points (general ones written in the page; per-scenario
  ones rendered from `notes.open` by `js/description.js`), with the **legend** in a panel on the right.
  When the design changes, update the Description (index.html) too. Going back to SCENARIOS reopens the last scenario.
  Old links still work: index.html#<scenario> forwards to scenarios.html, and description.html forwards to index.html.
- There is no display-options panel: these settings were decided on 2026-12-08 and are fixed in
  `DISPLAY` in `js/app.js`. The only user toggles are playback speed and **Voice** (read-aloud, next to
  the playback buttons).
- Pinning of open items was removed so the panel keeps a fixed number of rows. There is no counter
  either (see above), so items that scroll away are only visible with HIST.

## Domain rules for the checks (from the owner, an ACC controller)

Keep these in mind when writing scenarios or describing what the system checks:
- **Shortened frequency readbacks are normal and correct.** Pilots often drop the first digit,
  sometimes also the second, and don't say "decimal": 118.505 is read back as "18505" (or even
  "8505"). Only a frequency that differs in the digits actually said is a wrong readback. Scenario 1
  shows an accepted shortened readback ("28175" for 128.175), marked with a wavy blue underline
  (`{28175|=128.175}`): noteworthy, not necessarily wrong, the same meaning (and style) as a word below
  90 % certainty. How strictly to accept or flag these needs tuning (open question).
- Controllers enter clearances in the flight's label; Mode S already flags label input vs the pilot's
  selected level. The transcript check compares speech with the label input in the same spirit.
- **Don't overstate speech-recognition confusion.** The owner believes the system recognises digit
  sequences like 1242 vs 1422 much better than pilots do; a con claiming it mixes them up was removed
  from scenario 5 (2026-12-10).
- **No readback** (scenario 6): flagged as soon as anyone else transmits first on the frequency
  (another pilot or the controller), or after 12 s of silence after the instruction. Amber for now.
  Missing elements in a readback are purple for now. Colour choice for these needs more thought
  (show what's missing without fatigue).
- **Phone coordinations get the same checks as R/T** (scenario 7): when items are coordinated by
  phone, their readback is checked: times/estimates, levels, headings, fixes/waypoints, SIDs/STARs,
  callsigns, runways, QNH and anything else that is mandatory to read back in ATC. Wrong readbacks,
  blocked transmissions and low-confidence words are marked the same way in the phone transcript.
- **Coordination as context**: a phone agreement counts as context until it has been met, or the
  aircraft leaves the frequency. A clearance contradicting it gets a "Coordination Warning".
- **Existence check** (scenario 3): anything said that does not exist in the system data is flagged:
  arrival routes, waypoints and other fixes, VORs, and frequencies. It applies to the controller's own
  transmissions as well as readbacks.

## Code map

- `js/context.js`: sector context. **All data is fictitious** (repo is public). The arrival names
  besides NORTEL6Q, the sector numbers and the frequencies were invented.
- `js/history.js`: library of earlier, uneventful exchanges (R/T and phone). Each scenario's `history`
  list picks some; the engine lays them out before t = 0 so the transcripts start already "running"
  (R/T full, phone nearly full). They must agree with the starting state and contain no issues
  (the validator checks). Don't pick an exchange that clashes with the scenario, e.g. a flight's
  initial call when it calls in during the scenario.
- `js/scenarios.js`: the scenarios. The format and text markup are documented at the top of the file
  (`[callsign]`, `{element}`, `{element|issueId}`, `~lowconf~`, issues with `when`/`at`/`escalate`/`resolvedBy`).
- `js/engine.js`: pure functions. Everything shown is computed from scenario time `T`, so play, step
  and scrub all work the same way.
- `js/app.js`: rendering. Transcript rows use keyed reconcile so DOM nodes persist, which is what
  makes the fade/collapse animations possible.
- `tools/validate.js`: run after editing scenarios (`node tools/validate.js`).
- `tools/serve.js`: local preview with auto-reload (`npm start`, http://localhost:8080).

## Workflow

- **Keep the local preview server running** (the owner expects http://localhost:8080 to always be up).
  Start it detached so it survives Claude Code reaping background tasks:
  `Start-Process node -ArgumentList 'tools/serve.js','8080' -WorkingDirectory <repo> -WindowStyle Minimized`
  (check first that port 8080 isn't already in use). Then commit and push to `main`; Pages updates in
  about a minute.
- Quick visual check without installing anything: headless Edge with
  `--screenshot` on `file:///.../scenarios.html#<scenario>@<seconds>` (the hash opens a paused moment).
  Use the **file://** URL, not localhost: the auto-reload EventSource makes `--virtual-time-budget` hang.

## Scenario-by-scenario review (in progress since 2026-12-09)

The owner and Claude go through the scenarios one at a time. Claude explains the thinking: purpose,
how the display helps, pros, cons. The owner responds and changes are agreed. The outcome is
stored in `js/scenarios.js`:
- purpose and "how the display helps" are merged into the scenario's `description` and `lookFor`
  (scenario card; the owner found separate purpose/helps sections redundant)
- `notes.pros`, `notes.cons` are shown in an always-visible "Pros and cons" card (right column of the
  Scenarios page); `notes.open` is shown only on the Description page, gathered with the general points
- `notes.decisions` is kept as a record in the data but not shown on the page.
Done so far: **1 (normal)**, **2 (wrong-level)**: notes written, open questions on Mode S selected
level, styling of the correct vs wrong value, and the label wording. **3 (invalid-clearance, "Clearance that cannot be correct"; was invalid-star)**: card
and notes written, scope = routes/fixes/VORs/frequencies, label "Clearance Warning"; still open:
showing the correct value on the line, and flag timing. The old "similar callsigns" scenario was split
(2026-12-10) into **4 (unknown-callsign)** and **5 (wrong-aircraft; was similar-callsigns)**, both with
card and notes written. **6 (missing-readback)**: incomplete readback made a purple notice
("Incomplete Read-Back"), no readback stays amber ("No Read-Back"); card and notes written. Next:
**7 (coordination, "Phone coordination")**: "Coordination Warning" for a clearance against a phone
agreement, plus a phone readback error (estimate) to show phone lines get the same checks; card and
notes written. The wrong-frequency scenario was dropped (2026-12-10) as too close to 3 (old links
redirect to 3). **8 (uncertain)**: revised 2026-12-12 (see "Unclear audio" above: <90 % blue
underline, blue "Callsign Warning", amber ▲ for detected blocked transmissions); card and notes
written. **First pass of the review is complete (2026-12-12).** Open questions are in each scenario's
notes, and all of them are listed on the Description page.

## Open questions / likely next steps

See "Open questions for the team" in README.md. Proposed to the owner on 2026-12-08 and not built yet:
also clear items when **superseded** by a new clearance to the same flight, or when the **flight leaves
the frequency**. (Time-outs were dropped altogether on 2026-12-12.)
