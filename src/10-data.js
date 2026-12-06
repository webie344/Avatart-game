/* ============ data: fighters, abilities, difficulty ============ */
// every fighter shares ONE body (the mannequin); look + powers differ.
const FIGHTERS = [
  { id: 'sango', name: 'SANGO', title: 'Flame & Thunder', orisha: 'Orisha of fire & lightning', el: 'FIRE', col: '#ff7a1f', col2: '#ffd27a', skin: '#7a4a2b', scale: 1.0, spd: 1.0, hp: 100, glideK: 1.0, airJumps: 1, dmg: 1.0,
    abil: [
      { name: 'FLAME SURGE', desc: 'Blast a roaring surge of fire from both hands.', cd: 6, kind: 'flamesurge' },
      { name: 'SKY STRIKE', desc: 'A pillar of fire and lightning crashes down where you aim and breaks the earth.', cd: 8, kind: 'strike' },
      { name: 'FLAME DASH', desc: 'Burst forward as a streak of fire, scorching what you hit.', cd: 6, kind: 'charge' },
    ] },
  { id: 'oya', name: 'OYA', title: 'Wind Master', orisha: 'Orisha of storms & wind', el: 'WIND', col: '#b48cff', col2: '#e8dcff', skin: '#8a5a3b', scale: 0.99, spd: 1.08, hp: 92, glideK: 1.7, airJumps: 2, dmg: 1.0,
    abil: [
      { name: 'WIND SURGE', desc: 'Unleash a huge gust that hammers your foe back.', cd: 6, kind: 'windsurge' },
      { name: 'CYCLONE TWIRL', desc: 'Spin into a cyclone that drags your foe in and batters them.', cd: 8, kind: 'cyclone' },
      { name: 'WIND KICK', desc: 'Bend air from your legs and launch a flying kick.', cd: 5, kind: 'windkick' },
    ] },
  { id: 'yemoja', name: 'YEMOJA', title: 'Master of Waters', orisha: 'Orisha of rivers & the sea', el: 'WATER', col: '#38b6ff', col2: '#c9f0ff', skin: '#a0704a', scale: 1.0, spd: 1.0, hp: 105, glideK: 1.0, airJumps: 1, dmg: 0.95,
    abil: [
      { name: 'WATER SURGE', desc: 'Blast a crushing surge of water from both hands.', cd: 6, kind: 'watersurge' },
      { name: 'TIDAL WAVE', desc: 'Send a wide wave across the arena that knocks back.', cd: 8, kind: 'wave' },
      { name: 'HEALING SPRING', desc: 'Heal over time and take less damage.', cd: 13, kind: 'spring' },
    ] },
  { id: 'ogun', name: 'OGUN', title: 'Earth Bender', orisha: 'Orisha of earth & iron', el: 'EARTH', col: '#d1a45e', col2: '#8a6a40', skin: '#4e3020', scale: 1.06, spd: 0.95, hp: 118, glideK: 0.9, airJumps: 1, dmg: 1.2,
    abil: [
      { name: 'ROCK HURL', desc: 'Tear a boulder from the ground and launch it.', cd: 4, kind: 'rockhurl' },
      { name: 'ROCKSLIDE', desc: 'The ground bursts open where you look and blasts your foe off their feet.', cd: 8, kind: 'quake' },
      { name: 'ROCK SURF', desc: 'Ride a slab of rock and ram through your foe.', cd: 7, kind: 'rocksurf' },
    ] },
];
const DIFFS = [
  { name: 'EASY', react: 0.55, aggr: 0.35, dodge: 0.15, abil: 0.25, aim: 0.5 },
  { name: 'NORMAL', react: 0.36, aggr: 0.55, dodge: 0.35, abil: 0.45, aim: 0.75 },
  { name: 'HARD', react: 0.22, aggr: 0.75, dodge: 0.6, abil: 0.7, aim: 0.9 },
  { name: 'LEGEND', react: 0.12, aggr: 0.92, dodge: 0.82, abil: 0.95, aim: 1.0 },
];
const ARENA_R = 23.5;
const PH = { // physics / combat tuning
  runMax: 7.2, sprintMax: 8.8, accel: 46, fric: 16, airAccel: 15, gravity: 21, jumpV: 10.2, airJumpV: 9.0, fallMax: 26, glideFall: 2.0,
  glideSpeed: 9.6, rollT: 0.46, rollSpd: 12.5, rollCd: 0.85, iFrames: 0.34, hitR: 0.5, bodyH: 1.8,
  comboRange: 2.3, comboArc: 1.9, comboDmg: [6, 6, 9], comboT: [0.36, 0.34, 0.5], roundTime: 75, introT: 2.6, koT: 2.4,
};
