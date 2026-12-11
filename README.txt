STONEFIRE ARENA v0.9.9 - 1v1 elemental arena fighter (PWA, three.js). Original characters and art.
Four elements: EARTH, FIRE, WATER, WIND (you pick one, the AI gets a random other). Over-the-shoulder camera with a crosshair you aim with, Flow meter, dash charges, wall cling/climb/mantle,
spire walls, ragdoll knockdowns, best-of-3 rounds against an AI (Easy/Normal/Hard).

Controls (desktop): WASD move, mouse look + aim (click to capture the mouse), LMB 3-hit combo, RMB shot (boulder kick / fireball),
Q / C / F powers, SHIFT dash (2 charges), Space jump (double jump), jump into a wall to cling, hold W to climb, P pause.
 EARTH: Q Spire Wall (19 spikes - hold ATTACK to fire them one by one at the foe), C Rock Rise (platform), F Quake Wave.   FIRE: Q Flame Stream, C Fire Boost (ball of fire under your feet lifts you), F Fire Pillar.
 WATER: RMB Water Whip, Q Water Barrier (solid), C Ice Slide (toggle: rides an ice path you steer; aim up to climb; press C again to stop), F Tsunami.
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


v0.9.8  (new moves; every one of these was run headless against the real game code - spike firing, slide, flight, jump orbs, remote-player paths - but not yet seen on a phone)
- EARTH Spire Wall now raises 19 spikes (SPIKE_ROWS in src/45-moves.js). While spikes stand, holding ATTACK fires them one by one (every ~0.13 s, closest to the foe first): each tears free, tilts, slides along the ground, homes a little and slams into the foe (5 damage, short stun). The attack button shows how many are left.
- ICE SLIDE (water C) is now a toggle: it keeps going until you press C again (or jump / dash / get hit / run out of flow, max 14 s). Steer left/right with the move stick, aim up to make the ice climb and aim down to come back to the floor. Ice tiles are laid under your feet (with pillars when high up). You can fire your other powers while sliding; touching the foe knocks them back.
- FIRE BOOST (fire C): a ball of fire under your feet lifts you off the ground (no more fire from the hands).
- AIR: Gust Leap / glide now carries you on a ball of air (flight lasts 2.3 s); no tornado.
- New firm FLY stance for both: wide legs, soft knees, leaning into the flight, arms out.
- JUMP: every jump shows your element under your legs and boosts it a bit higher (+12%): water bubble, fire ball, air ball, rock.
- Online: the slide and the spikes are replicated to the other player (ridestop / spk messages, rd flag in snapshots).
- Tuning knobs: SPIKE_ROWS / RIDE_MAX / RIDE_DRAIN at the top of src/45-moves.js.


v0.9.9
- Touch UI: action buttons are smaller (44 px, jump 50 px) and use SVG icons instead of glyphs/text labels. Pause button is smaller and moved down from the top edge. Icons live in index.html, sizes in style.css.
- Q E C F R touch buttons moved down the left side (two rows just above the HP/flow bars) so they are within thumb reach.
- v0.9.9e: touch controls redesigned like CODM/Free Fire for thumbs-only play: big LMB under the right thumb, ring of RMB/DASH/JUMP, outer ring of Q E C F R (smaller, slightly faded). Right-side drag area and left joystick area stay free.
- v0.9.9f: SHIELD button (key X) for every element: water = sphere of water, air = sphere of wind, fire = flame wall in front, earth = giant boulder rising in front (press attack to blast it). Earth E (Stone Armor, orbiting stones) removed. Spikes now only fire where you face and only from spikes within ~7.5 m in front of you; no auto-aim/homing. Touch fan: inner ring RMB/DASH/SHIELD/JUMP. New file src/46-shields.js.
