/*
 * Scenarios. Each one is a scripted piece of frequency activity.
 *
 * history: ids from js/history.js (oldest first) that pre-fill the transcripts
 * before t = 0, so the scenario starts with the panels already running.
 *
 * Event fields
 *   t          seconds from scenario start when the transmission starts
 *   type       'TX' (controller), 'RX' (pilot) or 'PH' (phone; shown in the
 *              separate phone transcript window)
 *   who        PH only: who is speaking, e.g. 'APP', 'S7', or 'S4' (us)
 *   newCall    PH only: true = this line starts a new phone call (otherwise a
 *              new call is assumed after more than 4 s of silence)
 *   text       what is said, with light markup (see below)
 *   id         needed if other events/issues refer to this one
 *   rb         true = this is a clearance that expects a readback
 *   readbackOf id (or [ids]) of the clearance this transmission reads back
 *   sets       {cs, field: value} or an array of them: what the controller
 *              enters in the flight's label (system data, simulated), applied
 *              when the transmission ends. The system does NOT fill the lists
 *              from speech; it compares what was said with what was entered.
 *              (fields: cfl, xfl, star, transferred)
 *   issues     problems detected in this transmission (see below)
 *   blocked    true = blocked/garbled transmission (no text), give dur
 *   dur        override the auto-computed duration (seconds)
 *
 * Text markup
 *   [Scandinavian 1422]     a callsign (matched against context.traffic[].rt)
 *   {flight level 210}      a recognised clearance element
 *   {flight level 200|e1}   ... linked to issue e1 (highlighted when e1 shows)
 *   [Scandinavian 1422|e1]  same for callsigns
 *   {28175|=128.175}        accepted, but not a full readback: thin blue
 *                           underline ("taken as 128.175" is a note only)
 *   ~Swiss~ or ~Swiss%71~   recognised with less than 90 % certainty (the % is
 *                           a note only, not shown): wavy blue underline
 *   ~?descend~              word too unclear to transcribe: shown as a ? box;
 *                           "descend" is only used for timing and read-aloud
 *   ^^e1                    blocked transmission detected here (amber ▲),
 *                           linked to issue e1
 *
 * Issue fields
 *   id, level, short (label text), where level is 'info' (blue, information),
 *   'notice' (purple, caution), 'caution' (amber, warning) or 'warning' (red, unused),
 *   title, detail (notes for the design discussion, not shown on the
 *                screen; @{eventId} becomes "TX 14:31:41")
 *   when: 'end'  show when the transmission is complete instead of
 *                as soon as the linked words appear
 *   at           show at a fixed time (seconds after this event starts)
 *   noReply      true: "no readback" timing. Shows as soon as anyone else
 *                transmits first on the same channel, or after `silence`
 *                seconds (default 12) of silence after this transmission
 *   resolvedBy   id of the event that resolves it
 *   escalate     {at, level, short, detail}: escalate if not resolved by then
 *                (seconds after this event starts)
 *   cs           ICAO callsigns the issue concerns (default: this event's).
 *                Issues are only ever shown in the transcripts, never in the lists.
 *
 * description + lookFor: what the scenario is for and how the display helps
 * (shown in the scenario card).
 * notes (optional): the design discussion. pros/cons are shown on the Scenarios page,
 *   open questions on the Description page:
 *   {pros[], cons[], open[]}, plus decisions[] which is kept here as a record
 *   but not shown on the page.
 *   timeout      seconds until an unresolved issue fades to neutral. Unused:
 *                nothing times out, issues only clear when the correction
 *                is heard (owner, 2026-12-12)
 */
(window.AIR = window.AIR || {}).scenarios = [
  {
    id: 'normal',
    title: 'Normal traffic',
    start: '14:20:00',
    // earlier, uneventful exchanges that pre-fill the transcripts (js/history.js)
    history: ['nax7rk-call', 'sas1242-climb', 'wzz4gk-call', 'klm1104-descend', 'ph-app-arr', 'ph-s7-sas1242'],
    description:
      'The baseline: a calm minute where every readback is correct, so nothing is coloured. The panels should be almost invisible when all is well.',
    lookFor: [
      'One line per transmission: TX (you), RX (pilot). Phone calls have their own window.',
      'Words appear about 1.5 s behind the speech.',
      'Finnair\'s shortened readback "28175" is accepted, with a wavy blue underline: noteworthy, not necessarily wrong.',
      'CFL/XFL in the list are your label input; the system checks them against what was said.',
    ],
    notes: {
      pros: [
        'No amber or red at all in this scenario.',
        'Shows the core idea: the system understands the transmissions, not just transcribes them.',
      ],
      cons: [
        'Movement pulls the eye: streaming text and the blinking cursor are motion in the controller\'s peripheral vision next to the radar. At the same time, that movement is what shows that a transmission is coming in and the system is writing it. It is about finding the balance.',
        '8 rows is only 30–60 s of history when it is busy (HIST covers looking further back).',
      ],
      decisions: [
        'The system does not fill in the lists. The controller enters clearances in the flight\'s label (here: CFL/XFL in the traffic list, simulated). The AI compares what was said with what was entered and flags a mismatch, like today\'s Mode S check that flags when the controller\'s input differs from what the pilot has set.',
        'Phone calls get their own transcript window instead of sharing the R/T panel.',
        'The transfer window is removed; next sector and its frequency are columns in the traffic list.',
        'No highlight of the flight in the traffic list when its callsign is mentioned (highlighting the radar label instead is an open question).',
        'The transcripts are stand-alone: they read flight, flight plan and label data from the other systems, but never write back. Every marking, caution and warning is shown only in the phone and R/T transcripts; the lists are plain context.',
        'Frequency readbacks are often shortened: pilots drop the first, sometimes also the second digit, and "decimal" (118.505 read back as "18505"). The check must accept that as correct.',
        'A correct readback is not marked at all: no "awaiting readback" or "readback OK" symbols; all OK is invisible (2026-12-12).',
        'An accepted shortened readback gets a wavy blue underline. Wavy blue informs the controller of something noteworthy that is not necessarily wrong; the same style is used for words recognised with less than 90 % certainty (scenario 8) (2026-12-12).',
      ],
      open: [
        'Should the callsign in the flight\'s radar label be highlighted for a few seconds when it is mentioned on frequency?',
        'Could the radar labels be a place to feed information from the live transcript back to the controller (e.g. marking a flight with an open readback issue)? For now the transcripts are stand-alone and show everything themselves.',
        'How strictly shortened readbacks (e.g. "28175" for 128.175) are accepted or flagged needs tuning.',
      ],
    },
    events: [
      { t: 1, type: 'RX', text: 'Stockholm Control, [Lufthansa 2TC], {flight level 360}' },
      { t: 6, type: 'TX', text: '[Lufthansa 2TC], Stockholm Control, identified' },
      { id: 'c1', t: 10, type: 'TX', rb: true, text: '[Scandinavian 1422], descend {flight level 210}', sets: { cs: 'SAS1422', cfl: 210 } },
      { t: 15, type: 'RX', readbackOf: 'c1', text: 'Descend {flight level 210}, [Scandinavian 1422]' },
      { id: 'c2', t: 21, type: 'TX', rb: true, text: '[Finnair 3AB], contact Stockholm Control {128.175}, good day' },
      // shortened frequency readback, as pilots often do (128.175 -> "28175"): accepted as correct
      { t: 27.5, type: 'RX', readbackOf: 'c2', text: '{28175|=128.175}, [Finnair 3AB], good day', sets: { cs: 'FIN3AB', transferred: true } },
      { t: 34, type: 'PH', who: 'APP', text: 'Sector 4, Approach. [KLM 1104] at {flight level 110}, {speed 250} please' },
      { t: 41, type: 'PH', who: 'S4', text: '{Flight level 110}, {speed 250}, [KLM 1104]. Sector 4', sets: { cs: 'KLM1104', xfl: 110 } },
      { id: 'c3', t: 47.5, type: 'TX', rb: true, text: '[KLM 1104], descend {flight level 110}, reduce {speed 250} knots', sets: { cs: 'KLM1104', cfl: 110 } },
      { t: 54.5, type: 'RX', readbackOf: 'c3', text: 'Descend {flight level 110}, {speed 250} knots, [KLM 1104]' },
    ],
  },

  {
    id: 'wrong-level',
    title: 'Wrong readback, missed hearback',
    start: '14:31:40',
    // earlier, uneventful exchanges that pre-fill the transcripts (js/history.js)
    history: ['dlh2tc-call', 'sas1242-climb', 'nax7rk-call', 'wzz4gk-call', 'ph-s2-wzz4gk', 'ph-app-arr'],
    description:
      'Norwegian 7RK is cleared to FL210 but reads back FL200, while you are busy with Wizz Air. The system catches the missed hearback.',
    lookFor: [
      'FL200 in the readback and FL210 in your clearance turn amber, with amber dots on the left.',
      'The readback gets a "Read-Back Warning" label. It stays amber; nothing needs to be clicked.',
      'After the correct readback the markings clear and the label stays struck through.',
    ],
    notes: {
      pros: [
        'Catches the most serious common readback error at the earliest moment: when the readback is spoken. Today\'s Mode S check only reacts once the pilot has set the wrong level.',
        'The same mechanism covers what Mode S does not show: frequencies, routes, speeds.',
        'Fits the label comparison: you said 210 and entered 210, only the readback differs, so the system can be fairly sure where the error is.',
        'A generic "Read-Back Warning" label is quick to read and the same for every readback error; the dot on the left makes it easy to scan the column.',
      ],
      cons: [
        'A false alarm never goes away: if the speech-to-text mishears "two one zero" as "two zero zero", the controller heard it right and nothing gets "corrected", so the amber warning stays on the line (it only scrolls away).',
        'Without escalation, a wrong readback that has been missed for 20 seconds looks exactly like one that just appeared.',
        'The correct value in the clearance (FL210) is highlighted the same way as the wrong one (FL200), so the controller must read which one is wrong.',
        'The generic label does not say what is wrong; the details are only in the underlined words.',
        'If the controller accepts the readback ("descend FL200") instead of correcting it, the issue should count as superseded; that is not built yet.',
        'Once the lines scroll out of the 8 rows, nothing on screen shows that something is still unresolved (there is deliberately no counter); only HIST shows it. This is why the number of rows matters.',
      ],
      decisions: [
        'Stays amber; no escalation to red (2026-12-10).',
        'A small status column on the LEFT of each line (amber, purple or blue dot, ?) instead of symbols on the right; the right only has the highlighted label.',
        'The label is generic: "Read-Back Warning"; the details are in the underlined words.',
      ],
      open: [
        'Should the transcript read the Mode S selected level (it may read any system data) to confirm a wrong readback, or to clear the warning if the selected level shows the right value?',
        'Should the correct value in the clearance look different from the wrong value in the readback?',
      ],
    },
    events: [
      { id: 'c1', t: 1, type: 'TX', rb: true, text: '[Norwegian 7RK], descend {flight level 210|e1}', sets: { cs: 'NAX7RK', cfl: 210 } },
      {
        id: 'r1', t: 6, type: 'RX', readbackOf: 'c1', text: 'Descending {flight level 200|e1}, [Norwegian 7RK]',
        issues: [{
          id: 'e1', level: 'caution', when: 'end', resolvedBy: 'r2',
          short: 'Read-Back Warning',
          title: 'Readback does not match clearance',
          detail: 'Pilot read back FL200. Cleared level is FL210 (@{c1}).',
        }],
      },
      { id: 'c2', t: 12, type: 'TX', rb: true, text: '[Wizz Air 4GK], climb {flight level 340}', sets: { cs: 'WZZ4GK', cfl: 340 } },
      { t: 17, type: 'RX', readbackOf: 'c2', text: 'Climb {flight level 340}, [Wizz Air 4GK]' },
      { id: 'c3', t: 24, type: 'TX', rb: true, text: '[Norwegian 7RK], negative, descend {flight level 210}' },
      { id: 'r2', t: 29, type: 'RX', readbackOf: 'c3', text: 'Descending {flight level 210}, correction, [Norwegian 7RK]' },
    ],
  },

  {
    id: 'invalid-clearance',
    title: 'Clearance that cannot be correct',
    start: '14:40:12',
    // earlier, uneventful exchanges that pre-fill the transcripts (js/history.js)
    history: ['dlh2tc-call', 'klm1104-descend', 'sas1242-climb', 'nax7rk-speed', 'ph-app-arr', 'ph-s7-sas1242'],
    description:
      'You clear SAS1422 for the NORTEL 5Q arrival, which does not exist (it is NORTEL 6Q). Anything said that does not exist in the system is flagged: routes, fixes, VORs, frequencies.',
    lookFor: [
      'Right after "5Q" it turns amber with a "Clearance Warning" label, while you are still talking.',
      'The readback repeats the error and is marked too.',
      'Your correction clears it; the label stays struck through.',
    ],
    notes: {
      pros: [
        'Catches the controller\'s own slip before the pilot even answers; often it can be corrected in the same breath or the next transmission.',
        'Catches a classic real-world error: designators change with AIRAC cycles and the old one stays in habit (5Q after it became 6Q).',
        'Saves frequency time: otherwise the pilot finds no NORTEL 5Q in the FMS and has to query it.',
        'One check for everything that can be looked up in the system: arrival routes, waypoints and other fixes, VORs, frequencies.',
        'Same visual language as a wrong readback (amber words, amber dot, label), so nothing new to learn.',
      ],
      cons: [
        'A false flag on the controller\'s own correct clearance hurts trust a lot: if the speech-to-text hears "six" as "five", the system says you made a mistake you did not make. Probably needs a higher confidence threshold than readback checks.',
        'Names of fixes, waypoints and VORs are unusual words and hard for speech-to-text, which makes false flags more likely for exactly this check.',
        'The system data must be current: an out-of-date route or fix list (AIRAC, runway in use) produces false flags.',
        'Two amber dots for one error (clearance and readback). Correct, since both contain the wrong value, but it doubles the colour on screen.',
        'The flag appears while the controller is still talking and probably looking at the radar, so it may only be noticed after the transmission.',
      ],
      decisions: [
        'The check covers arrival routes, waypoints and other fixes, VORs and frequencies that do not exist in the system data (2026-12-10).',
        'The label is the generic category "Clearance Warning" (next to "Read-Back Warning" for readback errors); the wrong part is underlined.',
        'A separate scenario for a frequency that exists but does not fit the flight (transfer to the wrong next sector) was dropped as too close to this one (2026-12-10).',
      ],
      open: [
        'Should the system show the correct value (NORTEL 6Q) on the line? Otherwise it is not shown at all. Showing it is faster, but moves the system from spotting to advising (trust, liability).',
        'Flag as soon as the wrong word appears (now), or wait until the transmission is finished?',
      ],
    },
    events: [
      { t: 1, type: 'RX', text: 'Stockholm Control, [Scandinavian 1422], {flight level 250}' },
      {
        id: 'c1', t: 6, type: 'TX', rb: true,
        text: '[Scandinavian 1422], Stockholm Control, cleared {NORTEL 5Q|e1} arrival, descend {flight level 130}',
        sets: { cs: 'SAS1422', star: 'NORTEL5Q', cfl: 130 },
        issues: [{
          id: 'e1', level: 'caution', resolvedBy: 'r2',
          short: 'Clearance Warning',
          title: 'Arrival route does not exist',
          detail: 'NORTEL5Q is not a published arrival for ESSA. Arrival via NORTEL: NORTEL6Q.',
        }],
      },
      { t: 14, type: 'RX', readbackOf: 'c1', text: 'Cleared {NORTEL 5Q|e1} arrival, descend {flight level 130}, [Scandinavian 1422]' },
      { id: 'c2', t: 21, type: 'TX', rb: true, text: '[Scandinavian 1422], correction, cleared {NORTEL 6Q} arrival', sets: { cs: 'SAS1422', star: 'NORTEL6Q' } },
      { id: 'r2', t: 26, type: 'RX', readbackOf: 'c2', text: 'Cleared {NORTEL 6Q} arrival, [Scandinavian 1422]' },
    ],
  },

  {
    id: 'unknown-callsign',
    title: 'Callsign that does not exist',
    start: '14:44:20',
    // earlier, uneventful exchanges that pre-fill the transcripts (js/history.js)
    history: ['dlh2tc-call', 'sas1422-call', 'klm1104-descend', 'nax7rk-call', 'ph-app-arr', 'ph-s7-sas1242'],
    description:
      'You mean SAS1422 but say "Scandinavian 1424", a callsign that is not in the system. It is marked in blue: noteworthy, not necessarily wrong.',
    lookFor: [
      'The callsign gets a wavy blue underline, a blue dot and a blue "Callsign Warning" label.',
      'Blue is information: never an alert, and it stays on the line.',
      'SAS1422 asks if it was for them, and you confirm.',
    ],
    notes: {
      pros: [
        'Catches a slip of the tongue on the callsign before anyone acts on it, using only data the system already has (which flights exist).',
        'The label data could point to the flight that was probably meant (the one you just entered the clearance for), if that should be shown.',
        'Blue fits the risk: usually the pilots notice and ask, and the callsign may simply be a flight not yet in the system, so it informs rather than alerts.',
      ],
      cons: [
        'A misrecognised callsign (speech-to-text error) looks exactly like a callsign that does not exist, so false flags are likely, especially for callsigns with many digits.',
        'Flights that are not yet in the system (pop-ups, VFR, military, a late flight plan) would be flagged although the controller said them correctly.',
        'Pilots and controllers often shorten callsigns ("1422" or "Scandinavian 22"); the check must accept known abbreviations or it flags them.',
      ],
      decisions: [
        'Split from the old "similar callsigns" scenario (2026-12-10): one scenario for a callsign that does not exist, one for a readback by the wrong aircraft.',
        'A callsign the controller says that does not exist is blue information: wavy blue underline, blue dot, blue label "Callsign Warning". It never fades (2026-12-12; first light amber, then changed to blue).',
      ],
      open: [
        'Which "does not exist" sources count: sector lists only, all flight plans, the whole radar picture?',
        'Should abbreviated callsigns be accepted if they uniquely match one flight on frequency?',
      ],
    },
    events: [
      {
        id: 'c1', t: 1, type: 'TX', rb: true, text: '[Scandinavian 1424|e1], descend {flight level 210}',
        sets: { cs: 'SAS1422', cfl: 210 }, // you enter it in the label of the flight you meant
        issues: [{
          id: 'e1', level: 'info', wavy: true, resolvedBy: 'r3', cs: ['SAS1422'],
          short: 'Callsign Warning',
          title: 'Callsign not in the system',
          detail: 'There is no SAS1424 in the system data. Similar callsign on frequency: SAS1422, for which FL210 was just entered in the label.',
        }],
      },
      { t: 6.5, type: 'RX', text: 'Stockholm Control, [Scandinavian 1422], was that for us?' },
      { id: 'c3', t: 12, type: 'TX', rb: true, text: '[Scandinavian 1422], affirm, descend {flight level 210}' },
      { id: 'r3', t: 17.5, type: 'RX', readbackOf: ['c1', 'c3'], text: 'Descend {flight level 210}, [Scandinavian 1422]' },
    ],
  },

  {
    id: 'wrong-aircraft',
    title: 'Read back by the wrong aircraft',
    start: '14:47:30',
    // earlier, uneventful exchanges that pre-fill the transcripts (js/history.js)
    history: ['sas1422-call', 'dlh2tc-call', 'sas1242-climb', 'klm1104-descend', 'ph-s7-sas1242', 'ph-app-arr'],
    description:
      'SAS1242 and SAS1422 are both on frequency. A climb meant for SAS1242 is read back by SAS1422.',
    lookFor: [
      'The callsign that answered turns amber, both lines get amber dots, and the readback a "Read-Back Warning" label.',
      'No hint about similar callsigns beforehand; only the wrong readback is flagged.',
      'You tell SAS1422 "negative" and repeat the climb to SAS1242.',
    ],
    notes: {
      pros: [
        'Addresses a known, frequent problem using data the system already has: which callsigns are on frequency, and whom the clearance was for.',
        'Specific: the highlighted callsign shows exactly who answered.',
        'No extra hint just because similar callsigns exist, so no noise every time one of them is called.',
      ],
      cons: [
        'The silent case is not covered: if the wrong aircraft takes the clearance without reading back, the transcript sees nothing.',
        'Pilots often say callsigns unclearly or shorten them, which makes the check harder.',
      ],
      decisions: [
        'Amber, not red (2026-12-10): an amber underline on the callsign that read back, amber dots on the left, label "Read-Back Warning".',
        'No blue "similar callsign on frequency" hint.',
      ],
      open: [
        'Should the transcript read the Mode S selected level of SAS1422 to confirm whether it actually set FL340? That would also catch the silent case.',
        'Label wording: "Read-Back Warning" (as now) or "Callsign Warning"?',
      ],
    },
    events: [
      { id: 'c1', t: 1, type: 'TX', rb: true, text: '[Scandinavian 1242], climb {flight level 340}', sets: { cs: 'SAS1242', cfl: 340 } },
      {
        id: 'r1', t: 6, type: 'RX', readbackOf: 'c1', text: 'Climb {flight level 340}, [Scandinavian 1422|e1]',
        issues: [{
          id: 'e1', level: 'caution', when: 'end', resolvedBy: 'r2', cs: ['SAS1422', 'SAS1242'],
          short: 'Read-Back Warning',
          title: 'Read back by a different aircraft',
          detail: 'The climb to FL340 (@{c1}) was for SAS1242, but it was read back by SAS1422 (similar callsign on frequency). SAS1422 is cleared FL250, descending to ESSA.',
        }],
      },
      { id: 'c2', t: 12, type: 'TX', rb: true, text: '[Scandinavian 1422], negative, maintain {flight level 250}' },
      { id: 'r2', t: 17, type: 'RX', readbackOf: 'c2', text: 'Maintain {flight level 250}, [Scandinavian 1422]' },
      { id: 'c3', t: 23, type: 'TX', rb: true, text: '[Scandinavian 1242], climb {flight level 340}' },
      { id: 'r3', t: 28, type: 'RX', readbackOf: 'c3', text: 'Climb {flight level 340}, [Scandinavian 1242]' },
    ],
  },

  {
    id: 'missing-readback',
    title: 'Incomplete and missing readback',
    start: '14:55:02',
    // earlier, uneventful exchanges that pre-fill the transcripts (js/history.js)
    history: ['sas1422-call', 'nax7rk-call', 'wzz4gk-call', 'sas1242-climb', 'ph-app-arr', 'ph-s2-wzz4gk'],
    description:
      'A readback missing an element is common and usually harmless, so it is purple and you decide. No readback at all is amber.',
    lookFor: [
      'Finnair leaves out the frequency: it turns purple in your clearance, with an "Incomplete Read-Back" label. Purple is low-key: you decide whether to act.',
      'KLM does not answer: an amber "No Read-Back" appears as soon as someone else transmits, or after 12 s of silence.',
      'Both clear themselves when the missing part is heard.',
    ],
    notes: {
      pros: [
        'Incomplete readbacks are common and often harmless; purple shows them without competing with real errors, and leaves the decision to the controller.',
        '"No Read-Back" catches the instruction that is forgotten on a busy frequency: the controller moves on and nobody notices the reply never came.',
        'Both clear themselves when the missing part is heard on frequency.',
      ],
      cons: [
        'Which elements must be read back (levels, headings, speeds, frequencies, SSR codes, runway...) is defined by procedure; a missing frequency is formally a readback error, so making it purple downgrades it. The rules for what is purple and what is amber must be set carefully.',
        'A third colour (blue, purple, amber) is more to learn; purple is also close to the lavender used for other units in the phone transcript.',
        'Purple items do not count as open, so once a line has scrolled away nothing reminds the controller. That is the intention, but it is a trade-off.',
        'A pilot who is simply slow to answer on a quiet frequency is flagged after 12 s; the check must also accept non-standard replies ("roger", "wilco").',
      ],
      decisions: [
        'For now every missing element in a readback is a purple caution, "Incomplete Read-Back": visible but low-key, the controller decides (2026-12-10).',
        'Purple = caution: the system is sure something is missing but it is minor. Blue stays for "the system is unsure" (uncertain words, readback that cannot be verified).',
        'No readback at all is amber, "No Read-Back", for now.',
        '"No Read-Back" appears as soon as someone else transmits first (another pilot or the controller), or after 12 s of silence.',
      ],
      open: [
        'The choice of colour matters and needs more thought: it must show that something is missing without becoming fatiguing. For now all missing elements are purple and a missing readback is amber; whether some omissions (e.g. a level) deserve amber, or a missing readback purple, is still open.',
      ],
    },
    events: [
      { id: 'c1', t: 1, type: 'TX', rb: true, text: '[Finnair 3AB], contact Stockholm Control {128.175|e1}' },
      {
        id: 'r1', t: 7, type: 'RX', readbackOf: 'c1', text: 'Over to Control, [Finnair 3AB], good day',
        issues: [{
          id: 'e1', level: 'notice', resolvedBy: 'r2',
          short: 'Incomplete Read-Back',
          title: 'Readback without the frequency',
          detail: 'The frequency 128.175 (@{c1}) was not read back.',
        }],
      },
      { id: 'c2', t: 13, type: 'TX', rb: true, text: '[Finnair 3AB], read back frequency' },
      { id: 'r2', t: 17, type: 'RX', readbackOf: 'c2', text: '{128.175}, [Finnair 3AB]', sets: { cs: 'FIN3AB', transferred: true } },
      {
        id: 'c3', t: 23, type: 'TX', rb: true, text: '[KLM 1104], turn left {heading 250}',
        issues: [{
          id: 'e2', level: 'caution', noReply: true, resolvedBy: 'r3',
          short: 'No Read-Back',
          title: 'No readback received',
          detail: 'KLM1104 has not replied to the heading instruction.',
        }],
      },
      { id: 'c4', t: 28, type: 'TX', rb: true, text: '[Lufthansa 2TC], contact Stockholm Control {128.175}' },
      { t: 34, type: 'RX', readbackOf: 'c4', text: '{128.175}, [Lufthansa 2TC]', sets: { cs: 'DLH2TC', transferred: true } },
      { id: 'c5', t: 39.5, type: 'TX', rb: true, text: '[KLM 1104], I say again, turn left {heading 250}' },
      { id: 'r3', t: 45.5, type: 'RX', readbackOf: ['c3', 'c5'], text: 'Left {heading 250}, [KLM 1104], sorry' },
    ],
  },

  {
    id: 'coordination',
    title: 'Phone coordination',
    start: '15:12:20',
    // earlier, uneventful exchanges that pre-fill the transcripts (js/history.js)
    history: ['sas1422-call', 'dlh2tc-call', 'klm1104-descend', 'nax7rk-call', 'ph-app-arr', 'ph-s2-wzz4gk'],
    init: [{ cs: 'FIN3AB', cfl: 320, xfl: 360 }],
    description:
      'Phone calls are context for the R/T and get the same checks. You agree FL340 for Finnair with Sector 7, then clear it to FL360.',
    lookFor: [
      'The climb to FL360 turns amber with a "Coordination Warning" label.',
      'An agreement counts until it is met, or the flight leaves the frequency.',
      'On the phone you read back an estimate wrong (1527 for 1517): the same "Read-Back Warning" as on R/T.',
    ],
    notes: {
      pros: [
        'Uses the phone transcript as context: verbal coordination is linked to later R/T, which nothing does today.',
        'Two sources agree: the phone agreement and the XFL 340 you entered yourself. A clearance that contradicts both can be flagged with fair confidence.',
        'Catches a classic slip: an agreement made a minute ago is forgotten when the pilot asks for something else.',
        'Phone coordinations get the same checks as R/T, so coordinated estimates, levels and other items are readback-checked too.',
      ],
      cons: [
        'Coordinations are often informal, conditional or revised later ("340 unless…", another call, a system message the transcript does not hear), which gives false flags.',
        'Phone conversations are harder to understand than R/T: free-form language, two parties, no standard phraseology. Working out what was agreed, and by whom, is less reliable.',
        'The phone call may have scrolled out of the 5 phone rows; the agreement is then only visible with HIST.',
      ],
      decisions: [
        'Label "Coordination Warning" for a clearance that contradicts a phone agreement (2026-12-10).',
        'A phone agreement counts as context until it has been met, or the aircraft leaves the frequency.',
        'Phone coordinations get the same checks as R/T when such items are coordinated: readback of times/estimates, levels, headings, fixes/waypoints, SIDs/STARs, callsigns, runways, QNH and anything else that is mandatory to read back in ATC; plus wrong readbacks, blocked transmissions and low-confidence words.',
      ],
      open: [
        'Checking clearances against phone coordination is an idea worth discussing, but it may not be practical or feasible: agreements are often informal, conditional, or changed by other means.',
        'Should the agreement line in the phone panel also be marked when an R/T clearance contradicts it (linking the two panels)?',
      ],
    },
    events: [
      { t: 1, type: 'PH', who: 'S7', text: 'Sector 4, Sector 7. [Finnair 3AB], can I have it at {flight level 340}? Traffic at 360' },
      { id: 'p2', t: 9.5, type: 'PH', who: 'S4', text: '{Flight level 340}, [Finnair 3AB]. Approved', sets: { cs: 'FIN3AB', xfl: 340 } },
      { t: 14, type: 'RX', text: 'Stockholm Control, [Finnair 3AB], request climb {flight level 360}' },
      {
        id: 'c1', t: 20, type: 'TX', rb: true, text: '[Finnair 3AB], climb {flight level 360|e1}', sets: { cs: 'FIN3AB', cfl: 360 },
        issues: [{
          id: 'e1', level: 'caution', resolvedBy: 'r2',
          short: 'Coordination Warning',
          title: 'Conflicts with a phone coordination',
          detail: 'Agreed with Sector 7 (@{p2}): FIN3AB to be transferred at FL340, traffic at FL360. Valid until met, or the flight leaves the frequency.',
        }],
      },
      { t: 25, type: 'RX', readbackOf: 'c1', text: 'Climb {flight level 360|e1}, [Finnair 3AB]' },
      { id: 'c2', t: 31, type: 'TX', rb: true, text: '[Finnair 3AB], correction, climb {flight level 340} only, traffic above', sets: { cs: 'FIN3AB', cfl: 340 } },
      { id: 'r2', t: 37, type: 'RX', readbackOf: 'c2', text: 'Climb {flight level 340}, [Finnair 3AB]' },
      // phone readback check: an estimate read back wrong
      { id: 'p3', t: 42, type: 'PH', who: 'APP', rb: true, text: 'Sector 4, Approach. [Norwegian 7RK], estimate {ELTOK 1517}, {flight level 130}' },
      {
        id: 'p4', t: 49, type: 'PH', who: 'S4', readbackOf: 'p3', text: '{ELTOK 1527|e2}, {flight level 130}, [Norwegian 7RK]. Sector 4',
        issues: [{
          id: 'e2', level: 'caution', when: 'end', resolvedBy: 'p6', cs: ['NAX7RK'],
          short: 'Read-Back Warning',
          title: 'Estimate read back wrong',
          detail: 'Approach gave ELTOK 1517 for NAX7RK (@{p3}); it was read back as 1527.',
        }],
      },
      { id: 'p5', t: 55, type: 'PH', who: 'APP', rb: true, text: 'Negative, estimate {ELTOK 1517}' },
      { id: 'p6', t: 58.5, type: 'PH', who: 'S4', readbackOf: ['p3', 'p5'], text: '{1517}, copied. Sector 4' },
    ],
  },

  {
    id: 'uncertain',
    title: 'Unclear words and blocked transmission',
    start: '15:20:05',
    // earlier, uneventful exchanges that pre-fill the transcripts (js/history.js)
    history: ['sas1422-call', 'klm1104-descend', 'dlh2tc-call', 'sas1242-climb', 'ph-app-arr', 'ph-s7-sas1242'],
    description:
      'The system is honest about what it did not hear clearly: words below 90 % certainty get a wavy blue underline, unreadable words a ? box, and a detected blocked transmission an amber ▲.',
    lookFor: [
      '"Swiss 4GK" is uncertain and not in the system: wavy blue underline and a blue "Callsign Warning".',
      'KLM\'s readback has ? boxes and cannot be verified, so your clearance gets a blue ?.',
      'Norwegian\'s readback sounds fine, but an amber ▲ shows where a second station was detected; you ask the pilot to confirm.',
      'Blue stays on the line; the amber "Blocked Transmission" clears once the pilot has confirmed.',
    ],
    notes: {
      pros: [
        'Honest about uncertainty: every word below 90 % certainty is marked, so the controller sees exactly which words are the system\'s guess. That is what makes the other alerts trustworthy.',
        '"Callsign Warning" tells the controller something useful without guessing which flight was meant: it is either a wrong callsign or a flight not (yet) in the system.',
        'Blocked transmissions are flagged even when they sounded fine, and the ▲ shows from where on the text may be incomplete or partly from another station.',
        'Calm: uncertain words and unknown callsigns are blue and never count as alerts; only the blocked transmission is amber, and it clears once the pilot has confirmed.',
        'Words too unclear to transcribe are kept as ? boxes rather than dropped, so the controller sees that something was said.',
      ],
      cons: [
        'A fixed 90 % threshold may mark many words in normal operations (accents, noise) and fill the panel with blue; it will need tuning.',
        'The controller usually heard the bad audio too, so marking it may tell them what they already know.',
        'Detecting two simultaneous transmissions depends on the speech system; whether and how precisely it can do this is unknown.',
        'A small ▲ in the middle of a line is easy to miss; the label on the right says that a transmission was blocked, but not where.',
        'Blue labels never fade, so on a frequency with poor audio many lines may carry blue information at the same time.',
      ],
      decisions: [
        'Words recognised with less than 90 % certainty get a wavy blue underline (2026-12-12). Wavy blue means noteworthy but not necessarily wrong, which is why it is also used for accepted shortened readbacks ("28175", scenario 1).',
        'Blue is information: blue labels, markings and dots stay on the line and never fade or disappear.',
        'A pilot using a callsign that is not in the system is blue, and so is the controller saying one (scenario 4).',
        'A callsign heard that does not match any flight in the system gets a wavy blue underline and a blue "Callsign Warning" label, exactly like a callsign the controller says that is not in the system (scenario 4) (2026-12-12). No suggestion of which flight was meant.',
        'Whenever two stations are detected transmitting at the same time: an amber ▲ in the text where it was detected, and an amber "Blocked Transmission" label that stays until the pilot has confirmed (no time-out). Shown even if the transmission sounded fine. Only if the system can detect it; otherwise nothing.',
        'Words too unclear to transcribe are shown as ? boxes.',
      ],
      open: [
        'Is 90 % the right certainty threshold, and should it be tunable (per system, frequency or controller)?',
        'Can the speech-to-text system detect simultaneous transmissions, and pinpoint where in the transmission they start?',
        'Wording of the label for a readback that could not be verified ("RB unclear" for now).',
      ],
    },
    events: [
      {
        id: 'r0', t: 1, type: 'RX', text: 'Stockholm Control, [~Swiss%71~ 4GK|i1], {flight level 300}',
        issues: [{
          id: 'i1', level: 'info', wavy: true, when: 'end', resolvedBy: 'c1',
          short: 'Callsign Warning',
          title: 'Callsign not in the system',
          detail: 'Heard "Swiss 4GK", which does not match any flight in the system: either a wrong callsign, or a flight that is not (yet) in the system, e.g. calling up from elsewhere.',
        }],
      },
      { id: 'c1', t: 6.5, type: 'TX', text: '[Wizz Air 4GK], Stockholm Control, identified' },
      { id: 'c4', t: 11, type: 'TX', rb: true, text: '[KLM 1104], descend {flight level 190}', sets: { cs: 'KLM1104', cfl: 190 } },
      {
        id: 'r4', t: 16, type: 'RX', readbackOf: 'c4', text: '~?descend~ {flight level ~190%64~}, ~?KLM~ ~1104%58~',
        issues: [{
          id: 'i2', level: 'info', when: 'end', resolvedBy: 'r5', cs: ['KLM1104'],
          short: 'RB unclear',
          title: 'Readback could not be verified',
          detail: 'Parts of the readback were not understood (poor signal). Best guess: FL190 from KLM1104, which would match, but with low confidence.',
        }],
      },
      { id: 'c5', t: 22, type: 'TX', rb: true, text: '[KLM 1104], readability two, say again' },
      { id: 'r5', t: 27, type: 'RX', readbackOf: ['c4', 'c5'], text: 'Descend {flight level 190}, [KLM 1104]' },
      { id: 'c2', t: 33, type: 'TX', rb: true, text: '[Norwegian 7RK], descend {flight level 230}', sets: { cs: 'NAX7RK', cfl: 230 } },
      {
        // sounds like a normal readback, but a second station was detected from "230" onwards
        id: 'b1', t: 37.5, type: 'RX', text: 'Descend flight level ^^e1 230, [Norwegian 7RK]',
        issues: [{
          id: 'e1', level: 'caution', resolvedBy: 'r3', cs: ['NAX7RK'],
          short: 'Blocked Transmission',
          title: 'Blocked transmission detected',
          detail: 'Two stations were transmitting at the same time from the ▲ onwards. What follows may be incomplete or partly from another station, even if it sounded fine. A readback from NAX7RK was expected (@{c2}).',
        }],
      },
      { id: 'c3', t: 42, type: 'TX', rb: true, text: '[Norwegian 7RK], confirm descending {flight level 230}' },
      { id: 'r3', t: 48.5, type: 'RX', readbackOf: ['c2', 'c3'], text: 'Affirm, descending {flight level 230}, [Norwegian 7RK]' },
      // routine traffic after the blocked transmission
      { id: 'n1', t: 55, type: 'TX', rb: true, text: '[Scandinavian 1422], descend {flight level 130}, cleared {NORTEL 6Q} arrival', sets: { cs: 'SAS1422', cfl: 130 } },
      { t: 61.5, type: 'RX', readbackOf: 'n1', text: 'Descend {flight level 130}, cleared {NORTEL 6Q} arrival, [Scandinavian 1422]' },
      { t: 66, type: 'PH', who: 'APP', text: 'Sector 4, Approach. [KLM 1104] and [Norwegian 7RK], {speed 250} at the entry points' },
      { id: 'n2', t: 68.5, type: 'TX', rb: true, text: '[Scandinavian 1242], climb {flight level 340}', sets: { cs: 'SAS1242', cfl: 340 } },
      { t: 73.5, type: 'RX', readbackOf: 'n2', text: 'Climb {flight level 340}, [Scandinavian 1242]' },
      { t: 74, type: 'PH', who: 'S4', text: '{Speed 250}, [KLM 1104] and [Norwegian 7RK]. Sector 4' },
      { id: 'n3', t: 79, type: 'TX', rb: true, text: '[Wizz Air 4GK], climb {flight level 340}', sets: { cs: 'WZZ4GK', cfl: 340 } },
      { t: 84, type: 'RX', readbackOf: 'n3', text: 'Climb {flight level 340}, [Wizz Air 4GK]' },
      { id: 'n4', t: 89.5, type: 'TX', rb: true, text: '[Finnair 3AB], contact Stockholm Control {128.175}, good day' },
      { t: 96, type: 'RX', readbackOf: 'n4', text: '{128.175}, [Finnair 3AB], good day', sets: { cs: 'FIN3AB', transferred: true } },
    ],
  },
];
