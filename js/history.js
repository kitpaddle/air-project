/*
 * Earlier, uneventful exchanges used to pre-fill the transcripts so a scenario
 * starts with the panels already "running". Each scenario lists the ones it wants
 * in `history` (oldest first); the engine lays them out before t = 0.
 *
 * All texts must agree with the starting state in context.js (CFL/XFL etc.),
 * and none of them may contain issues. Same markup as in scenarios.js.
 * rbOf: index of the event in the same exchange that this one reads back.
 */
(window.AIR = window.AIR || {}).history = {
  /* ---- R/T ---- */
  'sas1422-call': [
    { type: 'RX', text: 'Stockholm Control, [Scandinavian 1422], passing {flight level 290}, descending {flight level 250}' },
    { type: 'TX', text: '[Scandinavian 1422], Stockholm Control, identified' },
  ],
  'sas1242-climb': [
    { type: 'TX', rb: true, text: '[Scandinavian 1242], climb {flight level 280}' },
    { type: 'RX', rbOf: 0, text: 'Climb {flight level 280}, [Scandinavian 1242]' },
  ],
  'nax7rk-call': [
    { type: 'RX', text: 'Stockholm Control, [Norwegian 7RK], {flight level 250}' },
    { type: 'TX', text: '[Norwegian 7RK], Stockholm Control, identified' },
  ],
  'nax7rk-speed': [
    { type: 'TX', rb: true, text: '[Norwegian 7RK], maintain {speed 280} knots or greater' },
    { type: 'RX', rbOf: 0, text: '{Speed 280} or greater, [Norwegian 7RK]' },
  ],
  'fin3ab-call': [
    { type: 'RX', text: 'Stockholm Control, [Finnair 3AB], {flight level 340}' },
    { type: 'TX', text: '[Finnair 3AB], Stockholm Control, identified' },
  ],
  'dlh2tc-call': [
    { type: 'RX', text: 'Stockholm Control, [Lufthansa 2TC], {flight level 360}' },
    { type: 'TX', text: '[Lufthansa 2TC], Stockholm Control, identified' },
  ],
  'klm1104-descend': [
    { type: 'TX', rb: true, text: '[KLM 1104], descend {flight level 230}' },
    { type: 'RX', rbOf: 0, text: 'Descend {flight level 230}, [KLM 1104]' },
  ],
  'wzz4gk-call': [
    { type: 'RX', text: 'Stockholm Control, [Wizz Air 4GK], passing {flight level 260} for {flight level 300}' },
    { type: 'TX', text: '[Wizz Air 4GK], Stockholm Control, identified' },
  ],

  /* ---- phone ---- */
  'ph-app-arr': [
    { type: 'PH', who: 'APP', text: 'Sector 4, Approach. Arrivals at {flight level 130}, {speed 250} at the entry points, please' },
    { type: 'PH', who: 'S4', text: '{Flight level 130}, {speed 250} at the entry points. Sector 4' },
  ],
  'ph-s7-sas1242': [
    { type: 'PH', who: 'S4', text: 'Sector 7, Sector 4. [Scandinavian 1242], climbing {flight level 280}, can I climb it further?' },
    { type: 'PH', who: 'S7', text: 'Yes, {flight level 340} for [Scandinavian 1242]. Sector 7' },
  ],
  'ph-s2-wzz4gk': [
    { type: 'PH', who: 'S2', text: 'Sector 4, Sector 2. [Wizz Air 4GK], {flight level 340} at the boundary, please' },
    { type: 'PH', who: 'S4', text: '{Flight level 340} at the boundary for [Wizz Air 4GK]. Sector 4' },
  ],
};
