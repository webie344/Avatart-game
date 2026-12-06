STONEFIRE ARENA v0.2 - 1v1 elemental arena fighter (PWA, three.js). Original characters and art.
Four elements: EARTH, FIRE, WATER, WIND (you pick one, the AI gets a random other). Over-the-shoulder camera with a crosshair you aim with, Flow meter, dash charges, wall cling/climb/mantle,
spire walls, ragdoll knockdowns, best-of-3 rounds against an AI (Easy/Normal/Hard).

Controls (desktop): WASD move, mouse look + aim (click to capture the mouse), LMB 3-hit combo, RMB shot (boulder kick / fireball),
Q / C / F powers, SHIFT dash (2 charges), Space jump (double jump), jump into a wall to cling, hold W to climb, P pause.
 EARTH: Q Spire Wall, C Rock Rise (platform), F Quake Wave.   FIRE: Q Flame Stream, C Fire Jet, F Fire Pillar.
 WATER: RMB Water Whip, Q Water Barrier (solid), C Wave Ride (leaves a slide path you move fast on), F Tsunami.
 WIND: RMB Air Blade, Q Cyclone (reflects shots), C Gust Leap (leap + glide), F Tornado (pulls then flings).
Touch: left joystick, drag the right side to look, on-screen ability buttons + JUMP.

Run: serve this folder over http(s) (e.g. python3 -m http.server) and open index.html. Needs internet once for three.js (cdn).
Rebuild after editing src/: sh build.sh
All tuning numbers live in 00-core.js (CFG, DIFFS) and the CAST table in 40-combat.js.
