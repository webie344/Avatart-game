STONEFIRE ARENA v0.5 - 1v1 elemental arena fighter (PWA, three.js). Original characters and art.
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


v0.3 changes
- New avatar: athletic V-shaped fighter with face, sleeveless top, wraps, boots; loose spring rig (overshoot/follow-through), relaxed idle vs fighting stance, lean into acceleration and bank into turns.
- Acrobatics: Space again in air = somersault (tuck + full rotation), wall-jump = flip leap, LMB in air = flying kick, 3rd punch = spin kick.
- New slot E: Earth STONE ARMOR (orbiting plates, 55% damage cut, no stagger), Fire LIGHTNING (charged jagged bolt, stun), Water ICE SPIKES (freezes; hitting a frozen foe shatters it for x1.5), Wind GALE BLAST (cone push, reflects projectiles). Water Q is now ICE WALL.
- FX: denser additive fire with smoke, spark/ice kinds, lightning bolts, flash lights, ground cracks, coloured debris.
Not verified in a real browser (logic tested headless only).

v0.4 ONLINE (Firebase + Firestore + Cloudinary + WebRTC)
Setup (about 10 minutes):
1. Firebase console: create a project, add a Web app, copy its config into netconfig.js.
2. Authentication > Sign-in method: enable Email/Password (and Google if you want it). Add your site's domain under Authentication > Settings > Authorized domains.
3. Firestore Database: create it, then paste firebase/firestore.rules into the Rules tab and Publish.
4. Cloudinary: Settings > Upload > add an UNSIGNED upload preset; put cloud name + preset name in netconfig.js. Never put the API secret in the app.
5. Host the folder over HTTPS (Firebase Hosting, Netlify, GitHub Pages...). It will not work from file://.
How it works: Firestore stores profiles (users), unique names (usernames) and challenges. When a challenge is accepted, the two browsers use the challenge document only to exchange WebRTC signalling, then play over a direct data channel (20 snapshots/s + instant events), so gameplay is low-latency and uses almost no Firestore reads/writes.
Each machine simulates every ability and only applies damage to its OWN fighter. Ranking is Elo (K=24), each player updates their own record.
Limits: ranking is client-trusted (a cheater could edit their own record; fix later with a Cloud Function). Players behind strict/symmetric NATs need a TURN server (netconfig.js iceServers). Not tested against live Firebase from here.

v0.5
- Feet are planted every frame (lowest boot pinned to the floor): no more sinking when walking, standing, landing or crouching.
- Muscular avatar: bigger chest/shoulders, pecs, abs, lats, traps, biceps/triceps, forearm and thigh/calf muscle, bald head. Earth is bare-chested.
- Bending strikes: RMB now alternates left-leg sweep, right-leg sweep and two-arm overhead swing; the element streams out along the limb and the projectile is released from it.
- SCYTHE (R, unlocks at level 3): launch, arch back, flying leg strike that throws a crescent of the element.
- Stances (pick in menu): BOXER, HORSE (lvl 2), LOW BEND (lvl 4), MONK (lvl 6). Victory flex pose after winning a round.
- Progression: XP from rounds/matches (more vs harder CPU / online). Each level +6 HP, +3% flow regen, +2% damage; lvl 5 third dash. XP is saved locally and to the online profile.
