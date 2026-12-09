STONEFIRE ARENA v0.9.5 - 1v1 elemental arena fighter (PWA, three.js). Original characters and art.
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

v0.6 SMOOTH AVATAR
- The body is now ONE skinned mesh (swept rings with blended bone weights), not stacked primitives: smooth shoulders/elbows/hips/knees, pecs/abs/lats/biceps/calves sculpted into the shape, one ink outline around the whole silhouette.
- Loose clothing: baggy trousers (lower legs swing on cloth bones), shirt hem, gathered cuffs; they lag the body in world space (spring-damped) so they sway with every run, stop, jump and kick.
- Follow-through: each joint has its own spring (hips stiff, spine/chest/neck/head and arms progressively springier and less damped).
- MENU > TUNE FEEL: sliders for joint stiffness/damping, lean, stride, bounce, cloth stiffness/damping/gravity. The preview jogs and stops so you can judge. Values save on the device; press COPY and send me the numbers to make them the defaults.
- Not seen in a real browser yet: if the character is invisible or distorted, tell me what you see (and your browser).

v0.7.1
- Legs ~17% longer (stretched below the hip; foot-pin lifts the body). Run cycle: bigger stride, knee drive, hip twist, and stride amplitude now scales from the first step.
- Sound rewritten: shaped-noise synth with room reverb. Earth = sub impact + rumble + falling gravel, Fire = whoomp + roar + crackle, Water = splash + swell + bubbles, Wind = two resonant gusts. Tested for clipping offline, NOT listened to: tell me which ones still sound wrong.

v0.7.2
- Slimmer, longer-limbed avatar (narrower torso/shoulders/arms/legs, larger head, legs +26%) to match the reference proportions.
- Camera pulled back and up (dist 5.0) so the whole body and stance are visible.
- Sound: master level ~2x and added low-end body (sub thumps, brown-noise layers on dash/swing/wind); your recording was ~19 dB quieter than the reference and had almost no energy below 500 Hz.

v0.8.0
- Avatar body rebuilt: V-shaped chest with trapezius slope, round shoulders, tapered arms, shapely legs, fitted trousers, thicker neck. Checked with a software skinning render of idle/run/surf/charge/lunge/sweep poses.
- Run lean/stride capped so it no longer folds forward; fire particles are now opaque chunky yellow-orange puffs like the reference.
- Poses/skills exist for every reference move; effect visuals NOT verified in a real renderer.

v0.9.0  REAL CHARACTER
- The body is now Mixamo "Remy" (assets/remy: mesh, skin weights, textures, clips) converted from the FBX files you sent. The procedural body still runs invisibly and its pose is retargeted onto Remy, so every existing move works. Fists are curled automatically.
- Real clips override matching moves (table REMY_MAP in src/25-remy.js): dash = Falling_To_Roll, sweep (RMB) = Baseball_Hit, crouch/landing = Jumping_Down. Add more Mixamo FBX files and they can be wired the same way (tools/fbxtool converts them).
- If assets/remy fails to load (offline first run, file://) the game falls back to the old body. Serve over http(s).
- NOT tested in a real browser: logic and poses were checked with a software skinning render only.

v0.9.1
- Fixed: the giant yellow "moon" fireball (my opaque fire experiment) is reverted to the soft additive fire; hair darkened; camera a little closer (4.0).

v0.9.2
- Real Mixamo clips wired: Running (looped, locked to the stride phase), Leg_Sweep (RMB left/right sweeps and the high kick), Surprise_Uppercut and Zombie_Attack (the two lunge punches), Standing_Melee_Attack_Downward (slam powers), Running_Jump (held airborne pose; hip height still comes from game physics). Table: REMY_MAP in src/25-remy.js.
- Possible cause of the avatar vanishing while moving: a bad (NaN) number in the retargeting making the skinned mesh disappear. Guards added (bad bone rotations fall back to bind pose, bad hip position resets the rig). NOT confirmed in a browser: if it still vanishes, tell me when (running, dashing, jumping?) and which device/browser.


v0.9.3
- Fixed: thumbs stuck out of the fists. The thumb now folds across the palm toward the pinky side (it used to curl straight down, hanging below the fist). Angles in FING in src/25-remy.js. Checked numerically on the skeleton, NOT seen in a browser: tell me if the thumb still looks wrong.

v0.9.4
- Fixed: avatar vanishing during roll/dash and landing crouch. The Mixamo clips store absolute hip heights (roll 0.12-2.3 m, landing 0.57-2.06 m); the game copied them, throwing the body out of view. Clip hip height is now a small clamped offset on top of physics (src/25-remy.js).
- Fixed: legs sinking into the floor when running/walking. The foot pin used ankle/toe joints, so heels and toe tips dipped through. It now uses heel / ball / toe-tip points taken from the real shoe mesh.
- Touch layout: Q, E, C, F, R moved to the top-left; right side keeps LMB, RMB, DASH, JUMP (style.css, bottom).
- Not yet seen in a browser: report anything that still looks off. Water-slide vanishing is NOT confirmed fixed (surf is a procedural pose with no clip).

v0.9.5  (checked by running the real avatar code headless + re-skinning the real meshes; not yet seen on a phone)
- FIXED the vanishing avatar: the joint-spring integrator in src/20-avatar.js was unstable in fast moves (punch, kick, lunge, slam, throw, sky strike...). Thigh angles grew ~1.5x per frame to ~1e11 so the body flew away until the move ended. Springs are now sub-stepped by stiffness and have a runaway guard. Tested at 120 / 60 / 30 fps: no divergence in any animation.
- FIXED legs sinking: the foot pin now uses ~100 real points across the shoe soles, and no longer fights the hidden rig's own pin (Remy's pin sat at its 0.5 m clamp while running). Lowest shoe point vs floor: was down to -8.5 cm (run/walk/crouch/slide), now within 0.2 cm in every grounded animation.
- FIXED the "backwards" fingers / odd thumb: the hands had no wrist roll (palms faced the wrong way in guard/punch). Hand orientation now comes from the hidden rig, with twist shared between forearm and wrist. Thumb pose re-fitted to the mesh so it tucks over the fingers (FING.Thumb in src/25-remy.js).
- Clip hip height (roll/landing) is a small clamped offset on top of physics (v0.9.4).
- Touch layout: Q E C F R top-left; LMB RMB DASH JUMP right (v0.9.4).

v0.9.6
- Wind / tornado: the stacked-cone look is replaced by a funnel of curling helical air streaks plus a faint core (makeVortex in src/40-combat.js). Not seen in a browser.

v0.9.7
- TSUNAMI is now a curling breaker wave (extruded profile + foam lines) with a spray head instead of boxes.
- FIRE PILLAR now erupts as a sustained spiralling fire column (helical flame streaks) that rises, narrows and fades, instead of a one-frame particle burst.
- Wind/tornado helical streaks (v0.9.6). None of these seen in a browser.

v0.9.8
- NEW clips from your FBX files (Boxing, Inside_Crescent_Kick), converted with tools/fbxtool and wired in REMY_MAP (src/25-remy.js). Hands and feet now follow the real Remy bones while a clip plays, so shots and trails leave the visible fist/foot.
- New skill slot G (one per element):
  FIRE  CRESCENT KICK  air only: you hang in the air, do the inside crescent kick and throw a big fire crescent plus two smaller ones from your leg.
  WIND  SKY FLIGHT     6 s of real flight (look up/down to climb/dive, WASD strafes, Space = lift, press G to land) with a tornado at the feet and a whirlwind at each hand. LMB = air blade, RMB = gale crescent while flying.
  WATER TIDAL FLURRY   boxing combo (4 punches, last one a heavy finisher). Melee when the foe is close, water shots when not.
  EARTH STONE BARRAGE  the same boxing combo with stone fists / rock shots.
- TORNADO rebuilt (src/35-vortex.js): shader-drawn funnel with a ragged, swaying silhouette, spiralling dust streaks, flared base and a swirling dust ring on the ground. FIRE PILLAR uses the same shader as a flame column. Checked by rendering the shader headless; the game itself has NOT been run in a browser.
- HUD: buttons are smaller and use SVG icons instead of names (ring colour = your element). Q E C F R G sit in the top-left group, moved lower on touch.


v0.9.9
- FIXED the "avatar just stands" during Tidal Flurry / Stone Barrage (G): the Mixamo Boxing clip is only a guard stance plus one jab, and the game had no punching pose of its own, so four punches fired while the body barely moved. Boxing now uses a procedural 4-punch combo (jab, cross, hook, lunging finisher) with hip/shoulder rotation and a forward step, timed to the same 0.34/0.54/0.80/1.20 s release times as the power (pose 'boxing' in src/20-avatar.js). The Boxing clip is no longer mapped.
- FIXED Wind SKY FLIGHT lying flat: the pose was a "superman" with the hips pitched ~57 deg forward. The avatar now stands UPRIGHT on the air, toes pointed, arms flowing out, leaning only a little when climbing or diving (pose 'fly').
- NEW clips converted from your FBX files with tools/fbxtool/addclips.py and registered in REMY_CLIPS (src/25-remy.js): hurricane (Hurricane_Kick), frisbee (Frisbee_Throw), gkthrow (Goalkeeper_Overhand_Throw), cast (Casting_Spell), shoulder (Shoulder_Throw__Aggressor). NOT wired to powers yet.
- Service worker cache bumped to v0.9.9 so old cached files are not served.
- Checked in a real headless Chromium run of the actual game (screenshots of the moves), not only offline maths.


v0.9.10 (reference-video pass, part 1: clips wired to powers with release-frame timing)
- REMY_SEG (src/25-remy.js) plays only the useful frames of the long new clips; each power's dur/fire is set so the effect spawns on the clip's release frame.
- RMB 3rd swing: Earth BOULDER = goalkeeper overhand throw, big 0.9-radius boulder leaves the right hand; Fire FIREBALL = same overhand throw, bigger fireball; Water/Wind = frisbee sidearm throw. (cast() sets act.anim/dur/fire for sweepI===2.)
- ROCK RISE uses the shoulder-throw bend-and-lift, with a rubble burst, dust ring and floor crack at release.
- LIGHTNING uses the casting-spell clip: low stance, bolts spiral around the body and a ground ring while charging (new pretick hook), thrust and bolt on release.
- FIRE PILLAR uses the casting-spell thrust.
- FLAME STREAM now streams from BOTH hands (twin rows like the reference).
- Tested in headless Chromium with screenshots of each move.
- STILL TO DO from the reference videos: quake-wave rock carpet, fire-jet vertical launch column, white hit flash, red low-HP screen edge / LOWFLOW tag, crescent kick ring look, Spire Wall rock look.


v0.9.11 (reference-video pass, part 2: everything from the list)
- SPIRE WALL: tall faceted flat-shaded grey rock cluster (main shard + 3 leaning shards, GSP geometry) like the reference.
- QUAKE WAVE: wider rock carpet (side spires every other step), 4x rubble chunks plus tan chunks on both sides of the wave.
- FIRE JET: no more somersault; leans flat when flying level, stays upright on a vertical launch, with a fire column under the launch, ground ring and embers.
- CRESCENT KICK (Fire G): now plays the Hurricane Kick clip (dur 1.6 s, kick lands at 1.16 s) with fire rings round the body while it spins; fxTrail window moved to match.
- HIT FLASH: white-out flash on hit (both avatars), replaces the faint orange tint.
- LOW HP: red-pink pulsing screen edge under 35% HP (#vig in index.html/style.css, updated in UI.hud). LOW FLOW tag already existed.
- All 11 imported clips now used: hurricane (crescent), frisbee, gkthrow, cast, shoulder (see v0.9.10).
- Verified in headless Chromium with screenshots of Spire Wall, Quake Wave, Fire Jet, Crescent Kick, Rock Rise, Lightning, boulder throw, boxing combo and upright flight.
- NOTE: close-up fire is bright; if the jet trail is too strong on your phone, lower the size in the A.type==='jet' block of src/40-combat.js.


v0.9.12
- Menu now shows "BUILD v0.9.12 · body: Remy · clips 16/16" so you can tell which build is running and whether the body and every clip loaded.
- EARTH RMB is now a two-step BOULDER: press once = BOULDER RISE (bend, pull a boulder out of the ground; it hovers and follows you for 7 s); press again = BOULDER KICK (leg-sweep clip) launches it at your aim point (22 dmg, big splash). Online sends 'rmb2' for the kick.
- HURRICANE / CRESCENT KICK (Fire G) now works from the GROUND: you hop up into the Hurricane Kick clip. Before, it only worked already airborne, which is why it was never seen.
- ARCHED SWIPE (swipeArc in src/40-combat.js): a glowing element-coloured arc sweeps round every leg-sweep RMB, the boulder kick, and repeated tilted arcs around the spinning hurricane kick.
