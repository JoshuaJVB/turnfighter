# Real Air-to-Air Missile Kinematics and Defeat (design reference for Turnfighter)

Source reliability key used below:
- **[A]** Primary or authoritative: Shaw, *Fighter Combat: Tactics and Maneuvering* (Naval Institute Press, 1985; full text OCR'd from the online PDF, page numbers are the book's). Science & Global Security peer-reviewed paper (He Yingbo & Qiu Yong, 2003).
- **[B]** Wikipedia, which summarises secondary sources. Good for headline specs, sometimes inconsistent between pages.
- **[C]** Simulator manuals and forums (DCS, VRS, War Thunder), blogs. These describe how a *game* models things. Use them only as a hint.

Shaw PDF: https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf

---

## 1. Missile energy budget: boost, sustain, coast; speed and turn decay; missile vs fighter g; overshoot

### Takeaway
Most air-to-air missiles are short-burn solid rockets: a few seconds of boost, sometimes a longer low-thrust sustain, then a long unpowered glide. Speed and agility peak near motor burnout and then only decay, so a missile that has been made to turn hard or fly far arrives slow and sluggish. Shaw's rule of thumb is that a missile needs about **5x the target's g** to complete an intercept. A missile that overshoots has to fly a lag-pursuit turn with bled-off energy, which it usually cannot complete.

### Cited Findings
- **Motor types.** Rockets are preferred for short-range missiles because of their very high thrust-to-weight over a short flight. Medium-range missiles often use a two-level solid motor: "an initial high-thrust booster and a longer-lasting, low-thrust sustainer". Longer-range designs move toward ramjets. — [A] [Shaw p.32](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Boost-glide profile.** "With many rocket-powered missiles there is a short period of rocket thrust followed by 'gliding,' or unpowered flight, for the remainder of their operation. Maximum speed, minimum weight (due to fuel exhaustion), and therefore greatest maneuverability … would generally occur near the time of motor burnout." — [A] [Shaw p.32](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Turn capability follows speed.** Aerodynamically controlled missiles "generally operate at speeds below their corner velocities", so they "often have their best turn performance at their highest speeds". Their turning is limited by lift and costs induced drag, so every turn bleeds energy. — [A] [Shaw p.32](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Thrust-vector control (TVC).** TVC works only while the motor burns and is "inoperable during a gliding flight segment". It can turn "nearly square corners at low speed" and does not depend on the atmosphere. Fixed control jets are a variant of the same idea. This is directly relevant to space. — [A] [Shaw p.33](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **AIM-7F/M Sparrow motor numbers.** The Hercules Mk 58 dual-thrust motor is most often cited (from the AIM-7 Standard Missile Characteristics sheet) as **5,750 lbf boost for 4.5 s, then 1,018 lbf sustain for 11 s**, about 15.5 s total. Independent analyses get roughly 3.5–4.0 s boost and 6.5–11.7 s sustain at an Isp of about 247 s. The DCS model uses a 3.7 s boost and 10.8 s sustain with 60.3 kg of propellant. The exact split is disputed. — [C] [DCS forum](https://forum.dcs.world/topic/338778-incorrect-aim-7-mk-58-rocket-motor-model/); [C] [Matrix forum](https://matrixgames.com/forums/viewtopic.php?f=10201&start=20&t=391360); conceptual design paper [turano.io](https://turano.io/projects/Launch_Systems.pdf)
- **AIM-120 AMRAAM.** Solid HTPB motor. The A/B and C-1 to C-4 are boost-sustain; the C-5 and later and the D are "booster only". Maximum speed is Mach 4. Range is about 75 km (A/B), about 90 km (C) and 130–160 km (D, officially classified). Wikipedia gives no burn time. — [B] [Wikipedia AIM-120](https://en.wikipedia.org/wiki/AIM-120_AMRAAM)
- **AIM-9 Sidewinder.** Mach 2.5+ (the AIM-9B was about Mach 1.7). The AIM-9J's longer-burning gas generator stretched powered-control flight time to **40 s**. The AIM-9X has two-axis TVC "rated at **60 g**". The AIM-9J's upgraded actuators "doubled the single-plane g capability". — [B] [Wikipedia AIM-9](https://en.wikipedia.org/wiki/AIM-9_Sidewinder)
- **R-73.** Mach 2.5, about 30 km operational range (31 km aerodynamic at altitude), minimum range about 300 m, cooled all-aspect IR seeker. — [B] [Wikipedia R-73](https://en.wikipedia.org/wiki/Vympel_R-73)
- **Missile g vs target g.** "Because of the usual large speed advantage of the missile over the target, a good rule of thumb is that the missile will require about five times the G capability of the target to complete a successful intercept." — [A] [Shaw p.59](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf). A DTIC boost-phase thesis found the kill vehicle needs at least **4x the target's acceleration**. — [A] [DTIC ADA424865](https://apps.dtic.mil/sti/tr/pdf/ADA424865.pdf) (search snippet only, not read in full)
- **Coast-phase decay.** After burnout, the farther away the target, the slower the missile arrives. Manoeuvring uses up missile energy, which cuts both the g it can pull at intercept and its range. — [C] [SimHQ](https://www.simhq.net/_air/air_099b.html)
- **Altitude.** Rocket thrust rises and drag falls with altitude. Missile aerodynamic range at 20,000 ft is roughly **2x** the sea-level value, and doubles again by 40,000 ft. Missiles are more manoeuvrable at low altitude (more air for the fins) but react more slowly up high. — [A] [Shaw pp.52–55](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Overshoot leads to lag pursuit.** Lag pursuit (nose behind the target) "may result of necessity if the missile is unable to make its intercept turn and overshoots the target's flight path". It is an inefficient trajectory. — [A] [Shaw p.36](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Lead changes over the flight.** Under PN, a boost-glide missile needs a large lead angle early (small speed advantage while still accelerating), less lead as speed builds, and then "after motor burnout the missile begins to decelerate and once again must increase its lead". So a late, slow missile has to point further off the target. — [A] [Shaw pp.37–38, Fig 1-8](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)

### Inferences
- A good minimal game model is: thrust phase(s) with fixed duration, then a coast where speed decays from drag, plus extra loss proportional to lateral acceleration (induced drag). Max lateral g is a function of current speed, highest at burnout. In space without drag, the equivalent "energy" is remaining delta-v (see section 6).
- Why overshoot is often fatal for the missile: when it passes the target it must reverse its heading with low speed and limited g, and any loss of seeker lock (gimbal limit) ends guidance outright.

### Gaps
- No public, reliable max-g figures for the AIM-120 or R-73, and no clean speed-vs-time curves. Commonly quoted numbers (for example "AIM-120 ~40 g") were not verified this session.
- Typical fighter structural limit (~9 g) is general knowledge, not sourced this session.

---

## 2. Guidance: proportional navigation, lead pursuit, seeker limits, lock time, IR vs radar

### Takeaway
Proportional navigation (PN) turns the missile at a rate proportional to how fast the line of sight (LOS) is rotating, with navigation constant N = 3–5. It flies a near-straight collision course against a non-manoeuvring target, but it assumes the target is moving straight at each instant, so target manoeuvres force continuous corrections that lag behind the target. Seekers have gimbal limits and gyro tracking-rate limits; hitting either usually ends guidance.

### Cited Findings
- **The law.** a_n = N · λ̇ · Vc, where λ̇ is the LOS rotation rate and Vc the closing velocity, with N "generally an integer from 3 to 5". Two bodies are on a collision course when the LOS direction does not change as range closes. — [B] [Wikipedia PN](https://en.wikipedia.org/wiki/Proportional_navigation). The same formula, with N′ usually between 3 and 5 (3 used), is applied to an exoatmospheric kill vehicle with divert thrusters. — [A] [Yong 2003 p.166](https://scienceandglobalsecurity.org/archive/sgs11yong.pdf)
- **Variants.** Augmented PN adds a target-acceleration term when that acceleration can be measured. True PN applies acceleration perpendicular to the LOS; pure PN applies it perpendicular to the missile's velocity (the energy-conserving form for fin-steered missiles). — [B] [Wikipedia PN](https://en.wikipedia.org/wiki/Proportional_navigation)
- **PN's assumption.** "Proportional navigation assumes that the target is traveling in a straight line at any moment; should the target be maneuvering, constant lead-angle changes are required." The lead needed depends on target speed, aspect and missile speed, with "no range dependence". — [A] [Shaw pp.37–38](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Pursuit modes compared** (constant-speed missile at about 1.5x target speed). Pure pursuit points straight at the target and ends in a tail chase. It is simple and keeps an IR missile in the rear hemisphere, but it wastes range, and its demand for manoeuvre "may easily exceed the weapon's turn capability", especially if the target turns toward it. Lead pursuit leads by too little and also ends in a tail chase; it is typical of beam-riders. Lead collision is a straight line and "generally the most efficient and ideally requires the least maneuvering". — [A] [Shaw pp.35–36, Fig 1-7](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Gimbal limits.** A seeker has "physical stops in all directions, called gimbal limits … If the seeker bumps the gimbal limit, the missile usually loses its guidance capability." This happens when the missile's speed advantage is low and the LOS rate is high: early in flight before full speed, and near max range when it "has decelerated greatly and must pull more and more lead". — [A] [Shaw p.43](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Gyro tracking-rate limit.** Seekers are gyro-stabilised. The rate at which the seeker's gyro can be precessed to follow the target "is limited, and it is often dependent on the target's signal-to-noise ratio". Hard-turning intercepts more often exceed this limit than the gimbal limit. — [A] [Shaw p.43](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Seeker field-of-view and off-boresight figures.**
  - AIM-9B: 4° field of view.
  - AIM-9D: >25° field of view with a 2.5° instantaneous field of view, narrowed to reject flares.
  - AIM-9G: 25° circular scan.
  - AIM-9X: ~90° off-boresight.

  — [B] [Wikipedia AIM-9](https://en.wikipedia.org/wiki/AIM-9_Sidewinder)

  R-73: 40° off-boresight; R-73E ±45°; R-74 ±60°; R-74M/RVV-MD ±75°. Helmet-sight cued. — [B] [Wikipedia R-73](https://en.wikipedia.org/wiki/Vympel_R-73)
- **Guidance families.** Passive homing uses target emissions (IR). Semi-active homes on energy reflected from someone else's illumination, usually the launcher (AIM-7). Active homing illuminates the target itself (AIM-120 terminal phase). Command and beam-rider guidance are used mostly by SAMs. — [A] [Shaw pp.34–38](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **AMRAAM phases.** Inertial flight to a predicted intercept point, with optional datalink midcourse updates from the launcher, then an active radar seeker for terminal homing. It can home passively on a jammer. — [B] [Wikipedia AIM-120](https://en.wikipedia.org/wiki/AIM-120_AMRAAM)
- **Doppler radar limits.** Doppler radars reject clutter by its closing speed. Beam-aspect targets have about the same Doppler shift as the ground and are lost in main-beam clutter when the radar looks down. A target can also be "closing or opening too fast to be detected". — [A] [Shaw pp.42–43](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Visual cue of a PN missile.** "A proportional-navigation weapon will attempt to gain lead and stabilize its position relative to the distant horizon", whereas a pure-pursuit missile "will appear to drift back along the horizon toward the rear of the defender's aircraft". — [A] [Shaw p.60](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Weaving targets.** An IEEE study found a PN-guided exoatmospheric kill vehicle fails to hit a spiral-manoeuvring target unless a dedicated weave guidance law is used. — [B] [IEEE 8274773](https://ieeexplore.ieee.org/document/8274773/) (abstract via search snippet)

### Inferences
- For a game, the PN missile's weakness is lag. Its command responds to LOS rate, which is filtered and delayed and limited by actuators or thrusters, so a target that reverses its manoeuvre just after the missile starts correcting gets an out-of-phase response (Shaw's reversal tactic, section 4).
- Gimbal limit and tracking-rate limit make good explicit, readable failure states: the "seeker lost" event.

### Gaps
- No public lock-on or acquisition times were found for modern IR missiles. Wikipedia gives an 11–22 s settling time only for the Soviet K-13/R-3S (from the AIM-9 page). Not verified further.

---

## 3. Launch envelopes: Rmax, Rne, aspect and closure; launch range as a decision

### Takeaway
Maximum range depends heavily on aspect: Shaw's example envelope is about **5:1** front-quarter vs rear-quarter. Rmax assumes the target keeps flying as it is. Rne is the range inside which the target cannot escape even by turning tail at once. Speeds, altitude and the target's turn direction reshape the envelope, so firing early buys first shot at the cost of an escapable missile.

### Cited Findings
- **Max kinematic range** is the range at which the missile can still guide to within lethal miss distance. It depends on propulsion, guidance, control, both aircraft's speeds and aspect. "One of the most striking features of this boundary is the great difference in maximum range between forward-quarter and rear-quarter shots: here, about five to one." — [A] [Shaw p.46](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Other envelope limits.**
  - Seeker range (target radar cross-section) can cap front-quarter range.
  - "Look-up required" beam zones exist because of Doppler clutter.
  - Wide beam-quarter zones have low fuzing probability: the missile may detonate on the far side.
  - Near stern max range there is a low-fuzing zone because closing speed is too low for the fuze.
  - Minimum range is set by fuze-arming time, turn capability, guidance reaction time, gimbal limits or tracking rate.

  — [A] [Shaw pp.46–47, Fig 1-9](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Manoeuvring target.** If the target turns at launch, the envelope becomes "highly asymmetrical". It is much longer on the "hot side" (the target flies out to meet the missile) than on the "cold side" (the target flies away). "By choosing the direction and rate of turn, the target can exert tremendous influence on this max-range envelope." — [A] [Shaw p.48](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Speed effects.** With both aircraft at Mach 1.0 instead of 0.4, forward-quarter range rises by more than 50% and rear-quarter range falls by more than 30%. A 100-knot target speed advantage cuts rear-quarter max range by 5–25%, and slower missiles suffer most. High altitude and high speed raise forward-quarter minimum range. — [A] [Shaw pp.54–55](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Rne.** Rne is the range at which the target stays inside max range even if it instantly turns to 180° aspect. The cockpit cue sits between Rmin and Rmax. The F/A-18 SHOOT cue is steady between Rmax and Rne and flashes between Rne and Rmin. Rne falls as target speed rises; launcher speed and altitude raise both Rne and Rmax. Rmax is significantly less than the missile's pure aerodynamic range (Raero). — [C] [VRS wiki AIM-120](https://forums.vrsimulations.com/support/index.php/AIM-120_AMRAAM); [C] [DCS forum on Rne](https://forum.dcs.world/topic/189177-rne-range-of-no-escape/); [C] [DCS F/A-18 guide](https://uploads.mudspike.com/original/3X/0/e/0ea669f67578fba4508b05adb73fd1fedbba0ece.pdf)
- **Inside Rne is not a guarantee.** Countermeasures, guidance failures or manoeuvres can still cause a miss. Patents describe a "Launch Success Zone" where evasion probability is below a threshold. — [C] (same DCS/VRS sources) and patent search results ([US 9777995](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9777995))
- **Defence starts before launch.** Shaw's missile-defence philosophy is: first deny the launch (range, aspect, aim), then present the least favourable shot, then attack the missile's subsystems. — [A] [Shaw p.52](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)

### Inferences
- For a game: display Rmax and Rne computed live against the target's current velocity versus a "turn tail now" prediction. Shots between Rne and Rmax are bets on the target not reacting. This is what makes launch range a real pilot decision.
- In a drag-free Newtonian setting the 5:1 aspect ratio still exists. It comes from relative velocity (a head-on target closes on the missile, a fleeing one runs from it), not from aerodynamics.

### Gaps
- Real Rne/Rmax tables are classified. Only the definitions and the shape of the trends are available.

---

## 4. Defeat techniques and their costs

### Takeaway
Defeats fall into four groups:
- **Kinematic**: turn away and run (drag) so the coasting missile runs out of energy or range, or keep it at the beam to maximise its turning demand.
- **Geometric / timing**: a last-ditch break or out-of-plane manoeuvre timed so the missile's lagging corrections cannot keep up.
- **Sensor**: notch, chaff, flares, throttle back, jamming.
- **Masking**: terrain, clouds, sun.

Each one costs the defender something: energy, position, initiative, or the ability to shoot back.

### Cited Findings
- **Drag / outrun.** If the missile is "detected near its forward-hemisphere maximum aerodynamic range, the target pilot may choose a hard turn away to place the threat in his rear quarter, accompanied by a dive and acceleration simply to outrun the reduced range capabilities of the weapon". For a max-range rear-hemisphere shot, the defender turns to put the missile "as close to dead astern as possible, diving and accelerating away". If unsure of the missile's range, keep it in sight for a last-second break. — [A] [Shaw p.60](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Break turn on unknown warning.** Use ECM, chaff and flares immediately, plus a break "hard as possible", plus a power reduction if it might be a heat seeker. Purposes:
  - raise the LOS rate;
  - rotate the hot tailpipe away from an IR seeker, or gain a beam aspect against a radar missile (which also degrades fuze and warhead);
  - see the threat.

  Break toward rear-hemisphere threats and away from forward-hemisphere threats, whichever reaches the beam soonest. Nose-low is preferred, because gravity adds g and puts the missile in look-down. — [A] [Shaw pp.58–59](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Speed matters.** Keep at least corner speed in hostile airspace, because maximum instantaneous turn rate and max g occur near corner velocity, and "deceleration is generally much quicker than acceleration in break-turn situations". — [A] [Shaw p.59](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **At the beam, go out of plane.** Once the missile is at the beam, keep turning in the same plane is "usually not advantageous" because it rotates the missile out of the beam. Instead make an out-of-plane break (roll about 90° and pull), "barrel-rolling around it only fast enough to keep it in a beam aspect". The beam gives the missile its highest LOS rate. — [A] [Shaw pp.59–60](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Timing.** "An out-of-plane maneuver performed too early will have little effect, while one begun late just may be too late. When in doubt, however, a slightly early response is usually preferable." Keep defending through the point of closest approach, because stopping early "could result in reduced miss distance". — [A] [Shaw pp.60–61](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Close-range forward-quarter shot: the reversal.** Break toward the missile, pulling it across the nose so it needs a big lead correction. When it starts correcting, reverse hard. "Missile guidance corrections will lag target maneuvers and produce out-of-phase missile responses", which often produces a wide overshoot. The barrel-roll variant (nose circling the missile) is "most effective when the missile is 30° to 60° off the target's nose", and works best against large, less agile missiles at high altitude where control reaction is slower. — [A] [Shaw p.61](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Pilot accounts (SAMs, Vietnam).**
  - Robin Olds: wait, push over at about −3 g to 550 kt, then "go up as hard as you can. It can't follow that and goes under."
  - Cunningham: "At the last moment I pulled up with eight Gs … The missile couldn't take the turn, going off a thousand feet below."
  - Cunningham, of a MiG-21's break as his own missile came off the rail: "The missile couldn't handle it, exploding out of lethal range."

  — [A] quoted in [Shaw pp.52, 58, 61](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **The cost of defending.** An all-aspect missile "must be honored with a radical defensive maneuver that must be continued as long as the weapon appears to have even the most remote possibility of guidance". This almost always leaves the defender defensive and open to a second shot. — [A] Shaw, via search summary ([BMS forum](https://forum.falcon-bms.com/topic/1095/missile-aerodynamics-project?page=5)), not re-read in the text this session.
- **Notching / beaming (radar).** Doppler radars filter out returns near the clutter Doppler, so a target flying perpendicular to the radar line, with ground behind it, disappears into the filter. With no ground behind (co-altitude or above), the same manoeuvre is just "beaming": it still costs the missile energy but does not blind the radar. — [A] concept from [Shaw pp.42–43, 55](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf); [C] wording from [VTOL VR wiki](https://vtol-vr.fandom.com/wiki/Tips_%26_Tricks)
- **Chaff physics.** Chaff starts with the aircraft's Doppler, which then decays almost exponentially as it slows. A narrow Doppler gate rejects it quickly, so chaff mainly works when the aircraft is already notching (its own Doppler near clutter). Doppler radars are "usually deceived only in beam aspects, but missile fuzing may be vulnerable at any aspect". — [A] patent [US 4599616](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4599616); [A] [Shaw p.57](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Flares.** A flare is a hotter point source that pulls the seeker. Countermeasures include narrower instantaneous field of view (AIM-9D) and discrimination logic (AIM-9M). Tests reportedly showed the AIM-9P/X rejecting US flares but tracking Soviet ones, put down to "different burn time, intensity and separation" (presented as a theory). — [A] [Shaw p.57](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf); [B] [Wikipedia AIM-9](https://en.wikipedia.org/wiki/AIM-9_Sidewinder)
- **Jamming.** Noise jamming denies range and works best at long range, but "burnthrough" happens as range closes. It can force less efficient pursuit trajectories and degrade fuzing. Deception jamming creates false targets or breaks track. Glint makes a missile guide on the centroid of closely spaced targets. — [A] [Shaw pp.55–57](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf). AMRAAM can home on a jammer. — [B] [Wikipedia AIM-120](https://en.wikipedia.org/wiki/AIM-120_AMRAAM)
- **Terrain and masking.** Low altitude, Earth curvature and terrain can cut acquisition range below aerodynamic range. Against a suspected heat seeker, break toward the sun or into cloud. Throttling back and IR masking delay acquisition. — [A] [Shaw pp.53, 55, 59](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)

### Inferences
- Costs to put in a game:
  - Drag/run costs position and forward offensive capability. You are cold and cannot shoot.
  - A break costs speed and energy (Shaw: deceleration is fast, re-acceleration slow) and often leaves you set up for the next shot.
  - Flares and chaff cost finite stores.
  - Notching needs a clutter background, a natural fit for asteroid, planet and station backdrops.
  - Throttle-back against IR costs speed.
- The core skill to reward is timing: a break started a few seconds before impact beats one started early or late. This needs a missile with finite turn rate or acceleration plus guidance lag.

### Gaps
- No quantitative data on optimal break-timing windows (seconds before impact) was found in open sources this session.

---

## 5. Warhead, fuze, miss distance and historical Pk

### Takeaway
Air-to-air warheads are small (about 7–20 kg) blast-fragmentation or continuous-rod types with proximity fuzes. Lethality falls quickly with miss distance, and beam-aspect geometry can make the fuze fire past the target. Historical kill probability (Pk) per missile was very low in Vietnam (about 8–19%) and much higher later (about 50–80%), mainly because of reliability, launch-envelope discipline and target quality rather than kinematics alone.

### Cited Findings
- **Warhead weights.**
  - AIM-120: 20 kg blast-fragmentation with a proximity and impact fuze.
  - AIM-9: 4.5 kg early blast-frag, 11 kg Mk 48 continuous rod (AIM-9D on), 9.4 kg WDU-17/B annular blast-frag (AIM-9M/X) with an IR proximity fuze.
  - R-73: 7.4–8 kg.

  — [B] [AIM-120](https://en.wikipedia.org/wiki/AIM-120_AMRAAM); [AIM-9](https://en.wikipedia.org/wiki/AIM-9_Sidewinder); [R-73](https://en.wikipedia.org/wiki/Vympel_R-73)
- **Fragments and miss distance.** Fragments "rapidly [lose] killing power as miss distance increases". Blast alone at altitude does little unless the missile hits. Expanding rods are meant to keep lethality to a greater radius but "often separate early", leaving gaps. "Larger expected miss distances and imprecise fuzes require bigger warheads." The fragment cone is thrown forward by the missile's own velocity. — [A] [Shaw p.45](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **The fuze is a weak link.** "Fuze design is one of the weakest links in missile systems." Functional delays tuned for tail-on intercepts detonate past the target in beam or head-on geometry. Adaptive fuzes and aimable warheads are the fixes. — [A] [Shaw pp.44–45](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Pk definition.** Pk = Phit × Pd × Rsys × Rw. Example: 0.9 × 0.5 × 0.85 × 0.9 = 0.344. — [B] [Wikipedia Pk](https://en.wikipedia.org/wiki/Probability_of_kill)
- **Vietnam, Rolling Thunder 1965–68 (Ault Report).** AIM-7 9.2%, AIM-4 9.2%, AIM-9 18%. Raw counts: AIM-9 29 hits from 187 launches (16%); AIM-7 27 from 340 (8%). Linebacker 1972–73: AIM-7 11%, AIM-9 19%. All AIM-9s over the war: 82 kills from 452 fired (18%). — [B] via search summary of [Ault Report](https://en.wikipedia.org/wiki/Ault_Report), [National Interest](https://nationalinterest.org/blog/reboot/baptized-fire-americas-f-4-phantoms-nearly-met-their-match-vietnam-188200)
- **By variant.** AIM-9E 8% (6 of 71 in 1972); AIM-9J 13%; AIM-9G 46% hit rate in Linebacker. — [B] [Wikipedia AIM-9](https://en.wikipedia.org/wiki/AIM-9_Sidewinder)
- **Why Vietnam Pk was low.**
  - 45% of AIM-7s and 37% of AIM-9s failed to launch or lock.
  - After evasive manoeuvres, Pk dropped to 8% (AIM-7) and 15% (AIM-9).
  - The AIM-7 scored about 80–90% in development and 50–60% in operational tests.
  - Other causes: vacuum-tube unreliability, and rules requiring visual identification, which forced shots outside the design envelope.

  — [B] search summary of [Ault Report](https://en.wikipedia.org/wiki/Ault_Report) / [usmilitaryarchive](https://usmilitaryarchive.com/view-article/f0aca988-4df6-4ce6-b812-892867ca1406/forging-the-missile-age-naval-aviator); CSBA report summary ([CSBA](https://csbaonline.org/research/publications/trends-in-air-to-air-combat-implications-for-future-air-superiority/))
- **Later conflicts.**
  - Falklands 1982, AIM-9L: about 80% of launches killed (another count: 21 of 24, 88%).
  - Gulf War 1991: AIM-7 about 51%, AIM-9 about 67% (CSBA data).
  - AIM-120 combat Pk about 0.59 (10 kills from 17 fired through 1999), against "relatively inept" opponents at numerical parity or superiority.

  — [B] [Wikipedia AIM-9](https://en.wikipedia.org/wiki/AIM-9_Sidewinder); [B] [Wikipedia AIM-120](https://en.wikipedia.org/wiki/AIM-120_AMRAAM); [A] [RAF Air & Space Power Review](https://www.raf.mod.uk/what-we-do/centre-for-air-and-space-power-studies/aspr/apr-vol15-iss2-3-pdf/)
- **Planning assumption.** CSBA (Stillion 2015, a database of more than 1,450 air-to-air victories since 1965) assumes Pk = 0.5 for future scenarios. Critics argue that is too high against modern jammers. — [A/B] [CSBA](https://csbaonline.org/research/publications/trends-in-air-to-air-combat-implications-for-future-air-superiority/); [C] [Secret Projects forum](https://www.secretprojects.co.uk/threads/csba-paper-trends-in-air-to-air-combat-implications-for-future-air-superiority.24207/)
- **Hit-to-kill (space).** In the Yong model, the kill vehicle and target are treated as 0.5 m and 1 m spheres, so a centre-to-centre miss under **0.75 m** is required. Simulated final misses reach about 0.05 m. — [A] [Yong 2003 pp.165, 171](https://scienceandglobalsecurity.org/archive/sgs11yong.pdf)

### Inferences
- A miss-distance-to-damage curve with a sharp falloff, plus an aspect-dependent fuze penalty at the beam, captures the "guided fine but did nothing" outcome.
- Historical Pk of roughly 10–60% means most missiles should miss when fired at an alert target from outside the no-escape zone. A game Pk near 1.0 would be unrealistic.

### Gaps
- No public proximity-fuze radius or lethal-radius numbers (metres) for the AIM-9, AIM-120 or R-73 were found.
- Figures in the Vietnam/Gulf sources mix "hit" and "kill" rates and differ by period and service. Treat them as ranges.

---

## 6. Missiles in space / Newtonian conditions (exoatmospheric kill vehicles)

### Takeaway
Exoatmospheric kill vehicles have no fins and no drag. They steer with divert thrusters (lateral rockets) and attitude jets, guided by PN, and the limiting resource is **divert delta-v (a few hundred m/s)** and **time-to-go**, not speed decay. They do not bleed energy by turning; they spend fuel. Defeat therefore means:
- shortening the kill vehicle's sensor acquisition range so it lacks time to divert (IR stealth, cooling);
- forcing a larger zero-effort miss than its delta-v can remove;
- manoeuvring (weaving or spiralling) beyond what its acceleration and guidance law can follow;
- decoys.

### Cited Findings
- **How a DACS works.** A divert and attitude control system (DACS) has two parts. Divert thrusters give lateral motion; attitude jets point the vehicle and control the divert direction. The modelled exoatmospheric kill vehicle (EKV) has 4 divert thrusters and 6 attitude nozzles. Divert thrusters work best when aligned with the centre of gravity. — [A] patent [US 2021/0404418](https://patents.justia.com/patent/20210404418); [B] [IEEE 8274773](https://ieeexplore.ieee.org/document/8274773/)
- **THAAD-like kill vehicle model (Yong 2003).**
  - Interceptor burnout speed 2.7 km/s.
  - Kill vehicle mass at endgame about 36 kg, with 3 g lateral acceleration (1,080 N divert thruster, 0.4 kg/s fuel at Isp 270 s).
  - 1.68 kg of fuel per axis gives about 4.2 s of thrust and about **150 m/s endgame divert per direction**. That removes at most about 1.0 km of miss in a 10 s window or 330 m in 5 s.
  - Total divert (midcourse + endgame) about 500 m/s, against LEAP's 420–550 m/s and an estimated 760 m/s for the national missile defence (NMD) kill vehicle.

  — [A] [Yong 2003 pp.160–161](https://scienceandglobalsecurity.org/archive/sgs11yong.pdf)
- **Midcourse divert.** Two midcourse corrections needed 48.8 m/s; six corrections every 15 s needed only 24.4 m/s. 100 m/s gives 3σ confidence. — [A] [Yong 2003 p.159](https://scienceandglobalsecurity.org/archive/sgs11yong.pdf)
- **Thruster response.** LEAP-type thrusters reach 90% thrust in about 5 ms (off in 3.8 ms), with ±10–15% repeatability. The minimum velocity bit is about 0.15 m/s, allowing millimetre-scale late correction. Thrusters are on/off and pulse-width modulated. — [A] [Yong 2003 pp.166–167](https://scienceandglobalsecurity.org/archive/sgs11yong.pdf)
- **Seeker.** 1° field of view, 256×256 focal-plane array (about 68 µrad per pixel), 50–100 km acquisition range. Doubling acquisition from 50 to 100 km barely improved results against a 160 m zero-effort miss. — [A] [Yong 2003 pp.165, 171](https://scienceandglobalsecurity.org/archive/sgs11yong.pdf)
- **Defeat by shrinking acquisition range.** Pk stays 100% while acquisition range is at least about 50 km (target above about 260 K). It "decreases quickly from 100% to near zero" as target temperature falls to 200 K (acquisition about 10 km). "The cause of the decrease in kill probability is due to a lack of available time for homing, not a lack of fuel." A white-painted balloon reaches 227–241 K in sunlight, enough to degrade the kill vehicle. — [A] [Yong 2003 pp.177–179](https://scienceandglobalsecurity.org/archive/sgs11yong.pdf)
- **Closing speed matters little.** Raising target speed from 5 to 7 km/s (closing about 9.7 km/s) changed Pk only slightly. — [A] [Yong 2003 pp.171, 178](https://scienceandglobalsecurity.org/archive/sgs11yong.pdf)
- **Acceleration ratio.** A kill vehicle needs at least about 4x the target's lateral acceleration (boost-phase study). — [A] [DTIC ADA424865](https://apps.dtic.mil/sti/tr/pdf/ADA424865.pdf) (snippet). This matches Shaw's atmospheric "5x" rule. — [A] [Shaw p.59](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)
- **Weaving targets.** A spiral-manoeuvring target defeats a PN-guided EKV unless a special weave guidance law is used. — [B] [IEEE 8274773](https://ieeexplore.ieee.org/document/8274773/)
- **Arrow 3** steers with a solid motor and thrust-vectoring nozzle rather than liquid or gas divert jets. — [B] [Wikipedia Arrow 3](https://en.wikipedia.org/wiki/Arrow_3) (search snippet)
- **TVC needs a burning motor.** Thrust-vector control "is not dependent on the atmosphere" but only works while the motor burns. — [A] [Shaw p.33](https://falcon.blu3wolf.com/Docs/Fighter%20Combat-Tactics%20and%20Maneuvering.pdf)

### Inferences (for a Newtonian space fighter)
- Replace "energy bleed" with a **delta-v budget**. A space missile does not slow down when it turns; it spends propellant. Turning cold works only if it makes the missile's required delta-v (to match or intercept your changing velocity) exceed what it has left. Every burn the target makes changes the predicted intercept point and forces the missile to spend more (zero-effort-miss growth). Missiles fired from far away, or at a target that keeps accelerating, run dry.
- The time-to-go / acceleration trade is the space analogue of the last-ditch break. Miss removable ≈ ½·a·t², so with a 3 g divert, 330 m needs about 5 s and 1 km about 10 s (Yong). A target that sidesteps late (inside the missile's remaining time multiplied by its accel ratio) wins. A target that is detected late, through low signature or a short sensor range, wins the same way.
- With no aerodynamic g limit, the space limits are **thrust/mass (max lateral accel)**, **delta-v**, **seeker field of view / gimbal and tracking rate**, and **guidance lag** (thruster response, filter delay). The 4–5x acceleration-ratio rule gives a sane starting balance point to tune from.
- Notching has no physical basis without a clutter background. Planets, stations or debris fields could provide one. Flares and decoys map directly onto IR or radar decoys and remain valid in vacuum.

### Gaps
- No open, verified divert delta-v for the GMD EKV itself was found. The 760 m/s figure is Yong's estimate.
- No sources were found on missile-vs-manoeuvring-spacecraft engagements (as opposed to ballistic targets). The space-fighter mapping above is inference.
