/*
 * Sector context: what the system "knows" besides the audio.
 * Flight plans, adjacent sectors, published arrivals, weather.
 * ALL VALUES ARE FICTITIOUS and only meant to make the mockup believable.
 */
(window.AIR = window.AIR || {}).context = {
  unit: 'STOCKHOLM ACC',
  sector: 'SECTOR 4',
  sectorCode: 'S4', // how our own sector is labelled in the phone transcript
  station: 'Stockholm Control',
  freq: '125.050',

  // Adjacent units a flight can be transferred to
  sectors: {
    S2: { name: 'Sector 2', freq: '134.640' },
    S7: { name: 'Sector 7', freq: '128.175' },
    APP: { name: 'Arlanda Approach', freq: '120.155' },
  },

  // Published arrival routes per destination
  stars: {
    ESSA: ['NORTEL6Q', 'ELTOK4Q', 'HMR3Q', 'XILAN2Q'],
  },

  // Traffic on frequency. rt = radiotelephony callsign as spoken.
  traffic: [
    { cs: 'SAS1422', rt: 'Scandinavian 1422', type: 'A20N', adep: 'ENGM', ades: 'ESSA', cfl: 250, xfl: 130, next: 'APP', star: 'NORTEL6Q' },
    { cs: 'SAS1242', rt: 'Scandinavian 1242', type: 'B738', adep: 'ESSA', ades: 'EFHK', cfl: 280, xfl: 340, next: 'S7' },
    { cs: 'NAX7RK', rt: 'Norwegian 7RK', type: 'B38M', adep: 'EKCH', ades: 'ESSA', cfl: 250, xfl: 130, next: 'APP', star: 'ELTOK4Q' },
    { cs: 'FIN3AB', rt: 'Finnair 3AB', type: 'A321', adep: 'EFHK', ades: 'EKCH', cfl: 340, xfl: 340, next: 'S7' },
    { cs: 'DLH2TC', rt: 'Lufthansa 2TC', type: 'A20N', adep: 'EDDF', ades: 'EFHK', cfl: 360, xfl: 360, next: 'S7' },
    { cs: 'KLM1104', rt: 'KLM 1104', type: 'E190', adep: 'EHAM', ades: 'ESSA', cfl: 230, xfl: 130, next: 'APP', star: 'HMR3Q' },
    { cs: 'WZZ4GK', rt: 'Wizz Air 4GK', type: 'A21N', adep: 'ESSA', ades: 'EPGD', cfl: 300, xfl: 340, next: 'S2' },
  ],

  // Groups of similar callsigns on frequency
  similar: [['SAS1422', 'SAS1242']],

  weather: [
    { ad: 'ESSA', qnh: 1008, wind: '210/12', rwy: '19R 19L', metar: 'ESSA 071420Z 21012KT 9999 FEW025 BKN040 03/M01 Q1008 NOSIG' },
    { ad: 'ESGG', qnh: 1011, wind: '230/15', rwy: '21', metar: 'ESGG 071420Z 23015KT 9999 SCT030 06/02 Q1011 NOSIG' },
    { ad: 'ESNU', qnh: 1004, wind: '180/08', rwy: '14', metar: 'ESNU 071420Z 18008KT 9999 OVC012 01/M01 Q1004' },
    { ad: 'EFHK', qnh: 1006, wind: '200/10', rwy: '22L 22R', metar: 'EFHK 071420Z 20010KT 9999 BKN018 02/M02 Q1006 NOSIG' },
  ],
};
