# JS / open-source libraries for game AI decision-making (Turnfighter decision layer)

Method note: package facts (version, release date, licence, unpacked size, module format, dependencies) were read from the npm registry JSON (`https://registry.npmjs.org/<pkg>`) on 2026-11-28. GitHub stars / last push / archived status came from the GitHub REST API (`api.github.com/repos/<owner>/<repo>`) the same day. Determinism checks were done by downloading each package tarball (`npm pack`, not executed) and grepping the shipped JS for `Math.random`, `Date.now`, `new Date`, `performance.now`, `setTimeout`, `setInterval`, `requestAnimationFrame`. Those are labelled "[npm registry]", "[GitHub API]" and "[tarball grep]" below, with the registry or repo URL as the source.

## Q1. Which JS/TS libraries exist, and are they maintained, licensed, ES-module usable without a bundler, and deterministic?

### Takeaway
Only a few candidates are both maintained and loadable in the browser as plain ES modules: XState, robot3, behavior3 (codetypess), goap-solver, and Yuka (Yuka is a dormant single-file ESM). Mistreevous is the best-documented behaviour-tree library for determinism, because RNG and clock can be injected, but it ships CommonJS only. Every library is built around per-tick/per-event agents. None adds much over a hand-written layer for a decision made once per 2.3 s turn.

### Cited Findings

**Yuka (general game AI: steering, FSM, goal-driven "Think", fuzzy logic, navigation)**
- Latest npm release 0.7.8, published 2022-09-17. MIT, 1.03 MB unpacked, no dependencies. Ships `build/yuka.module.js`, a single-file ESM build that can be imported directly [npm registry] — [npm: yuka](https://registry.npmjs.org/yuka)
- 1,466 stars, not archived, 6 open issues. Last commits are 2023-01-16 ("Updated builds", "Update LICENSE"), and the last code commit is v0.7.8 on 2022-09-17. The repo's pushed_at of 2026-10-20 does not reflect any commit on the default branch. It looks dormant, not archived [GitHub API] — [Mugen87/yuka](https://github.com/Mugen87/yuka)
- Shipped classes include SteeringBehavior plus Seek/Flee/Arrive/Pursuit/Evade/Interpose/OffsetPursuit/ObstacleAvoidance/Wander, Vehicle, SteeringManager, State/StateMachine, Goal/CompositeGoal/GoalEvaluator/Think, the Fuzzy* set and rule classes with FuzzyModule, MemorySystem/Vision, AStar/NavMesh, Regulator and TaskQueue [tarball grep of class names] — [npm: yuka](https://registry.npmjs.org/yuka)
- README: "classes for state-driven and goal-driven agent design", "build-in vehicle model and steering behaviors", "fuzzy inference system". It recommends Buckland's *Programming Game AI by Example* as the conceptual basis. Engine-independent — [Yuka README](https://github.com/Mugen87/yuka)
- Determinism: 30 `Math.random` occurrences. They sit in `MathUtils` (randFloat/randInt/choice/generateUUID), `WanderBehavior` and `NavMesh`. No seeding hook was found [tarball grep] — [npm: yuka](https://registry.npmjs.org/yuka)

**Mistreevous (behaviour trees with a text DSL or JSON definition)**
- Latest 4.3.1, published 2025-07-24. MIT, 492 KB unpacked. Its only dependency, `lotto-draw`, is bundled into the dist [npm registry; tarball] — [npm: mistreevous](https://registry.npmjs.org/mistreevous)
- 148 stars, not archived, 8 open issues. Recent commits are dependency bumps and npm audit (2026-03-26, 2026-06-14, 2026-08-07) [GitHub API] — [nikkorn/mistreevous](https://github.com/nikkorn/mistreevous)
- Module format: `dist/index.js` is an esbuild CommonJS bundle (`module.exports`/`require`). The package has no `module` or `exports` ESM entry, so a bare `<script type="module">` import does not work without conversion [tarball inspection] — [npm: mistreevous](https://registry.npmjs.org/mistreevous)
- Determinism: README options include `random` ("can be useful in seeding all random numbers used in the running of a tree instance to make any behaviour completely deterministic"), used for lotto nodes and wait/repeat/retry bounds. They also include `getDeltaTime`. Without it, `wait` nodes use `Date.prototype.getTime()` (wall clock). The code falls back to `Math.random` only when `random` is not supplied. `createUid` also uses `Math.random`, but only for node IDs [README + tarball grep] — [mistreevous README](https://github.com/nikkorn/mistreevous)

**BehaviorTree.js (Calamari, npm `behaviortree`)**
- Latest dist-tag is 3.0.0-beta.1, published 2023-01-21. npm says MIT, but the GitHub API reports no detected licence (`null`). Depends on `core-js`. 235 KB [npm registry; GitHub API] — [npm: behaviortree](https://registry.npmjs.org/behaviortree), [Calamari/BehaviorTree.js](https://github.com/Calamari/BehaviorTree.js)
- 339 stars, 15 open issues, last push 2026-03-09 [GitHub API] — [Calamari/BehaviorTree.js](https://github.com/Calamari/BehaviorTree.js)
- Determinism: 2× `Math.random` and 2× `setTimeout` in the shipped lib [tarball grep] — [npm: behaviortree](https://registry.npmjs.org/behaviortree)

**behavior3 (codetypess/behavior3-ts, npm `behavior3`) and the original behavior3js**
- `behavior3` 3.0.0, published 2026-11-09. MIT, `type: module`, `dist/index.mjs` (162 KB) with named exports (Blackboard, Tree, Node …), no dependencies. 61 stars, pushed 2026-11-12 [npm registry; GitHub API] — [npm: behavior3](https://registry.npmjs.org/behavior3), [codetypess/behavior3-ts](https://github.com/codetypess/behavior3-ts)
- 5× `Math.random` in dist. I did not check which nodes use them [tarball grep] — [npm: behavior3](https://registry.npmjs.org/behavior3)
- Original `behavior3js`: last release 0.2.2, 2017-06-27. Last push 2021-12-23, 430 stars. Effectively abandoned [npm registry; GitHub API] — [npm: behavior3js](https://registry.npmjs.org/behavior3js), [behavior3/behavior3js](https://github.com/behavior3/behavior3js)

**XState (statecharts / FSM)**
- Latest 5.33.4, published 2026-11-07 (registry modified 2026-11-27). MIT, 2.3 MB unpacked (all builds), no dependencies. ESM entry `dist/xstate.esm.js` with relative chunk imports. 30,580 stars, pushed 2026-11-28, 92 open issues. Actively maintained [npm registry; GitHub API] — [npm: xstate](https://registry.npmjs.org/xstate), [statelyai/xstate](https://github.com/statelyai/xstate)
- Determinism: 13× `Math.random`, 8× `Date.now`, 42× `setTimeout` across dist. The `Math.random` uses seen are default IDs for scheduled delayed events (`schedule: (…, id = Math.random().toString(36)…)`) and graph session IDs. Timers drive delayed transitions. XState exports `SimulatedClock` for controlled time [tarball grep] — [npm: xstate](https://registry.npmjs.org/xstate)
- `@xstate/fsm` (the small FSM): last release 2.1.0, 2023-06-21. Superseded [npm registry] — [npm: @xstate/fsm](https://registry.npmjs.org/@xstate/fsm)

**robot3 (small FSM)**
- Latest 1.4.0, published 2026-10-05. BSD-2-Clause, 29 KB unpacked, no dependencies. 2,209 stars, pushed 2026-10-31. The `exports` field maps `import` to `./machine.js` (ESM), and the CJS build is ~6.7 KB [npm registry; GitHub API; tarball] — [npm: robot3](https://registry.npmjs.org/robot3), [matthewp/robot](https://github.com/matthewp/robot)
- No `Math.random`/timers found in the shipped CJS build [tarball grep] — [npm: robot3](https://registry.npmjs.org/robot3)

**javascript-state-machine**
- Last release 3.1.0, 2018-07-12. Abandoned [npm registry] — [npm: javascript-state-machine](https://registry.npmjs.org/javascript-state-machine)

**GOAP**
- `goap-solver` 0.4.0, published 2025-12-29. MIT, `type: module`, plain ESM files with `.js` relative imports. No randomness or timers found. 4 stars [npm registry; GitHub API; tarball grep] — [npm search "goap"](https://registry.npmjs.org/-/v1/search?text=goap), [13luck/goap-solver](https://github.com/13luck/goap-solver)
- `goap` 1.1.1 (2018) is stale [npm search] — [npm search "goap"](https://registry.npmjs.org/-/v1/search?text=goap)

**HTN**
- `htn-ai` (GamePlanHTN port) 1.2.1, published 2025-11-03. MIT, ESM `dist/index.mjs`. It imports bare `loglevel`, so it needs an import map or vendoring. The linked GitHub repo has 6 stars and was last pushed 2022-12-21. That conflicts with the 2025 npm date (the repo link may be stale) [npm search; tarball; GitHub API] — [npm search "htn planner"](https://registry.npmjs.org/-/v1/search?text=htn+planner), [TotallyGatsby/GamePlanHTN](https://github.com/TotallyGatsby/GamePlanHTN)
- Others found: `htn-plan` 1.2.1 (2026-02-27, no repo link) and `stella-htn-js` 1.0.0 (2025-07-16; repo URL returned 404). Both have very low downloads (~18–25/month) [npm search; GitHub API] — [npm search "htn planner"](https://registry.npmjs.org/-/v1/search?text=htn+planner)

**Utility AI**
- `utility-ai` 0.0.3 (2018-02-07, 33 downloads/month) is stale [npm registry] — [npm: utility-ai](https://registry.npmjs.org/utility-ai)
- `utilitai` 0.0.4 (2025-05-23) ships only TypeScript source (`src/main.ts`, 145 lines). It is not runnable without compiling. 0 stars, no licence detected on GitHub [npm search; tarball; GitHub API] — [npm search "utility ai"](https://registry.npmjs.org/-/v1/search?text=utility+ai), [WestonVincze/utility-ai](https://github.com/WestonVincze/utility-ai)

**Fuzzy logic**
- `es6-fuzz` 7.1.1, published 2026-07-12. MIT, `type: commonjs`, depends on `boon-js`. 50 stars, pushed 2026-11-18 [npm registry; GitHub API] — [npm: es6-fuzz](https://registry.npmjs.org/es6-fuzz), [sebs/es6-fuzz](https://github.com/sebs/es6-fuzz)
- `fuzzylogic` 0.3.5 (2017) is stale [npm registry] — [npm: fuzzylogic](https://registry.npmjs.org/fuzzylogic)
- Yuka also includes a fuzzy module (above).

**Other**
- `js-son-agent` 0.0.17 (2024-06-30, BSD-2-Clause) is a belief-desire-intention agent library [npm registry] — [npm: js-son-agent](https://registry.npmjs.org/js-son-agent)
- `ts-behavior-tree` 1.2.0 (2019) is stale [npm registry] — [npm: ts-behavior-tree](https://registry.npmjs.org/ts-behavior-tree)

### Inferences
- Libraries that work with no bundler or import map: Yuka (`yuka.module.js`), XState (`dist/xstate.esm.js`), robot3 (`machine.js`), behavior3 (`dist/index.mjs`) and goap-solver. Mistreevous (CJS) and es6-fuzz (CJS) would need a CDN ESM conversion or a vendored converted copy. htn-ai needs `loglevel` mapped. utilitai needs compiling.
- Determinism: robot3 and goap-solver had no hidden randomness or clock in the grep. Mistreevous is deterministic if `random` and `getDeltaTime` are supplied. XState is deterministic for synchronous transitions without delayed events or auto-IDs mattering. Yuka and BehaviorTree.js call unseeded `Math.random` with no hook. behavior3's 5 uses are unchecked.
- A pilot-mode FSM with hysteresis for 5 modes is a few dozen lines by hand. robot3 or XState would add a dependency but no capability the turn loop needs.

### Gaps
- I did not inspect which behavior3 (codetypess) nodes use `Math.random`, or whether a seeding hook exists.
- I did not check whether es6-fuzz's `boon-js` dependency is browser-safe.
- I did not test any library running in the actual browser game. ESM usability is inferred from package entries.

## Q2. Do any target turn-based planning (decide once per turn) rather than per-frame real-time agents?

### Takeaway
None of the decision-architecture libraries (Yuka, Mistreevous, BehaviorTree.js, behavior3, XState) is designed for "decide once per turn". All assume a tick or event loop. They can be ticked once per turn, but then the tick, delta-time and running-state machinery does nothing. The only turn-oriented JS library found is an MCTS package (multimcts, Q4), and it assumes sequential turns.

### Cited Findings
- Mistreevous exposes `getDeltaTime` for `wait` nodes and defaults to wall-clock time. This shows a per-update, time-driven design — [mistreevous README](https://github.com/nikkorn/mistreevous)
- Yuka ships a `Regulator` class and a `Time` class, and its steering is a Vehicle/SteeringManager model updated per frame [tarball class list] — [npm: yuka](https://registry.npmjs.org/yuka)
- XState's delayed transitions are implemented with `setTimeout` scheduling, and it provides a `SimulatedClock` [tarball grep] — [npm: xstate](https://registry.npmjs.org/xstate)
- The Game AI Pro chapter notes that oscillation arises "If your AI agent is attempting to decide something every frame". One fix it describes is to stall decisions until the current action finishes (The Sims Medieval decided only when the interaction queue was empty) — [Graham, "An Introduction to Utility Theory", Game AI Pro ch. 9](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter09_An_Introduction_to_Utility_Theory.pdf)
- multimcts describes itself as "TypeScript Monte Carlo Tree Search for multi-team turn-based games" [README in tarball] — [npm: multimcts](https://registry.npmjs.org/multimcts), [taylorvance/multimcts-js](https://github.com/taylorvance/multimcts-js)

### Inferences
- Turnfighter's 2.3 s committed turn already removes per-frame oscillation. Hysteresis is only needed across turns (mode switches between turn N and N+1). A sticky bonus on the current mode or a minimum-dwell counter is enough.
- BT "running" status is meant for multi-frame actions. In Turnfighter one manoeuvre spans a whole turn, so a BT would mostly be used as a priority selector, which is a sorted if/else.

### Gaps
- I found no JS library built specifically around simultaneous-commit turn planning for real-time-physics games.

## Q3. Is Infinite Axis Utility AI (Dave Mark) available as a library, or typically hand-rolled? What do practitioners recommend for small games?

### Takeaway
No JS/TS IAUS library exists. The open implementations found are .NET, C++, Unity DOTS, Unreal and Rust, plus the Curvature editor. The few npm "utility AI" packages are stale, or are TS source with 0 stars. Practitioners commonly hand-roll utility scoring and pair it with inertia or bucketing. A frequent hybrid puts utility at the top level and simple sequencing below.

### Cited Findings
- Open IAUS implementations: SonarBeserk/iaus-net (.NET, editor based on Curvature), pkok/behavior-engine (C++), DreamersIncStudios/ECS-IAUS-sytstem (Unity DOTS learning project), ProjectBorealis/IAUS (UE5 BT plugin, MIT, needs a custom engine patch), apoch/curvature (utility AI editor by Mike Lewis, based on IAUS with Guild Wars 2 refinements), and a Rust "ai" crate by Dom Williams — [iaus-net](https://github.com/SonarBeserk/iaus-net), [behavior-engine](https://github.com/pkok/behavior-engine), [ECS-IAUS](https://github.com/DreamersIncStudios/ECS-IAUS-sytstem), [ProjectBorealis/IAUS](https://github.com/ProjectBorealis/IAUS), [curvature](https://github.com/apoch/curvature), [Dom Williams](https://domwillia.ms/closed-sourcening/)
- IAUS came from Dave Mark and Mike Lewis. It was presented at GDC 2015 as "Building a Better Centaur: AI at Massive Scale" (Guild Wars 2: Heart of Thorns) — [GDC Vault](http://www.gdcvault.com/play/1021848/Building-a-Better-Centaur-AI), [Game Developer GDC 2015 AI Summit preview](https://www.gamedeveloper.com/programming/learn-to-make-games-smarter-at-the-gdc-2015-ai-summit)
- Earlier Mark & Dill GDC talks: "Improving AI Decision Modeling Through Utility Theory" (2010) and "Embracing the Dark Art of Mathematical Modeling in AI" (2012) — [GDC10 slides](https://media.gdcvault.com/gdc10/slides/MarkDill_ImprovingAIUtilityTheory.pdf), [gameai.com blog](http://gameai.com/blog/?p=92)
- Game AI Pro ch. 9 (David "Rez" Graham) recommends normalised 0–1 scores, response curves (linear, quadratic, logistic, piecewise linear) and bucketing / dual utility, where higher-priority buckets always win if any action in them is valid. For oscillation it recommends a bonus weight for the current action, cooldowns, or stalling decisions until the action completes — [Game AI Pro ch. 9](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter09_An_Introduction_to_Utility_Theory.pdf)
- Dual-utility reasoning combines absolute (bucket/priority) and relative (weight) utility, shown on Zoo Tycoon 2 — [Dill, Game AI Pro 2 ch. 3](https://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter03_Dual-Utility_Reasoning.pdf)
- Merrill describes adding utility selection inside an existing behaviour tree — [Game AI Pro ch. 10](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter10_Building_Utility_Decisions_into_Your_Existing_Behavior_Tree.pdf)
- Tom Looman (Unreal) moved from BTs to utility because each new BT task could affect other parts of the tree, and that only became visible in play — [Tom Looman, Utility AI part 1](https://tomlooman.com/unreal-engine-utility-ai-part1/)
- An indie studio moved from BTs to utility AI as complexity grew. Its reasons: BTs are case-based and predictable, big trees scale badly, and in utility AI a new action just needs new scorers — [Game Developer, "Indie AI Programming"](https://www.gamedeveloper.com/programming/indie-ai-programming-from-behaviour-trees-to-utility-ai)
- Counterpoints from forum practitioners: utility can get messy, and choosing and holding priorities (switching) is the key problem. Common hybrid: utility at the top level to select global behaviour, with BT micro-behaviours below. Others report utility is awkward for sequences, but easy to debug by logging why each action lost — [Urho3D forum](https://discourse-urho3d.github.io/t/ai-utility-vs-behaviortrees/3092/), [Moonjump forum](https://moonjump.com/forum/game-dev/behavior-trees-feel-like-overkill-for-most-game-enemy-ai-anyone-else-just-using-utility-scoring-5792a2)
- A GameDev.net commenter highlights the Centaur talk's tips on early exit and ordering considerations — [GameDev.net thread](https://www.gamedev.net/forums/topic/686840-help-me-understand-utility-ai/5334458/)

### Inferences
- For Turnfighter's pilot tier, the published recipe maps directly to a small hand-written module: per-mode considerations → response curves → multiplied or averaged → current-mode bonus → argmax. Bucketing would give disengage priority over attack. It is roughly a curve helper plus a table of modes, and Curvature could be used only as a design reference.
- The manoeuvre tier is already a utility system (167 candidates × weighted score). Mode-specific weight sets is the dual-utility pattern applied one level down.

### Gaps
- I could not read the "Building a Better Centaur" talk content directly (video only). The consideration and curve details come from secondary sources.

## Q4. Any JS/OSS implementations of MCTS or search for simultaneous-move games worth reusing?

### Takeaway
The JS MCTS packages are small and mostly stale. The one current one (multimcts, 2026) supports injectable RNG and clock but models sequential team turns. Decoupled UCT (DUCT) is the standard, simple simultaneous-move variant and is easy to hand-write. Turnfighter's 167-candidate continuous action space and costly 115-step rollouts make full MCTS questionable anyway.

### Cited Findings
- npm MCTS packages: `mcts` 0.0.8 (2017, lodash, no licence field), `gmcts` 0.1.2 (2019), `macao` 2.0.1 (2018), `mcts-ai` 0.1.8 (2018), `@pogotc/mcts` 1.0.1 (2020) and `multimcts` 2.2.1 (2026-04-23). All have ~30–100 downloads/month [npm search] — [npm search "monte carlo tree search"](https://registry.npmjs.org/-/v1/search?text=monte+carlo+tree+search)
- multimcts: MIT, ESM, 0 stars, pushed 2026-04-24. Options `random` (default `Math.random`) and `now` (default `performance.now`) are injectable. Its benchmark covers "multi-team turn order" (Isolation 3-player), so it is sequential, not simultaneous [tarball; GitHub API] — [taylorvance/multimcts-js](https://github.com/taylorvance/multimcts-js)
- Simultaneous-move MCTS literature: in Tak, Lanctot & Winands (CIG 2014), Decoupled UCT performed best across nine simultaneous-move games despite its theoretical shortcomings. Sequential UCT, Exp3 and Regret Matching were also compared — [Tak et al. 2014](https://mlanctot.info/files/papers/cig14-smmctsggp.pdf)
- In DUCT, each player keeps independent statistics over its own moves at each node and picks by its own UCB. The joint action then advances the state — [Lanctot et al., Tron case study](https://www.semanticscholar.org/paper/Monte-Carlo-Tree-Search-for-Simultaneous-Move-A-in-Lanctot-Wittlinger/9974a6f6ed5aaba04f42ec9641e1393b372a7565), [Lisý et al. 2013](https://arxiv.org/pdf/1310.8613)
- DUCT is known not to converge to Nash equilibrium even in a simple one-stage simultaneous game. Hannan-consistent selection (Exp3, regret matching) is needed for convergence guarantees — [Lisý et al. 2013](https://arxiv.org/pdf/1310.8613), [arXiv 1509.00149](https://arxiv.org/pdf/1509.00149)
- OpenSpiel (C++/Python) supports simultaneous-move games as a framework. I did not confirm a specific SM-MCTS file — [OpenSpiel paper](https://arxiv.org/pdf/1908.09453)
- There is an MCTS-based tactical manoeuvring paper for air combat. I found it but did not read it — [arXiv 2009.08807](https://arxiv.org/pdf/2009.08807)

### Inferences
- If opponent-aware search is wanted, the cheapest step is a depth-1 simultaneous matrix: own candidates × a few predicted enemy replies, scored by worst-case or average. Regret matching over that matrix is a natural next step. All of this is tens of lines and uses the existing sim. None of the JS packages fits simultaneous continuous-action turns without rewriting their core.
- I did not benchmark the cost: 167 candidates × 115 sim steps per turn already, so any tree search multiplies that by the reply count × depth.

### Gaps
- No JS implementation of DUCT/SM-MCTS was found. Absence is based on npm search results for "monte carlo tree search", not an exhaustive GitHub search.
- I did not read arXiv 2009.08807 (MCTS tactical manoeuvring), which may be directly relevant to air-combat manoeuvre search.

## Q5. Known downsides of adopting each (complexity, debugging, fit for 3D Newtonian control)

### Takeaway
The main costs are a mismatch with a once-per-turn design, determinism leaks (unseeded `Math.random`, wall-clock timers), module-format friction in a no-bundler project, and abandonment risk. Yuka's steering is point-mass Seek/Arrive (maxSpeed/maxForce vehicle) and does not fit a 6DoF rigid body controlled through throttles, stick and pedals. It does not replace the sim-predicted candidate search.

### Cited Findings
- Yuka: dormant since 2022–23. Unseeded `Math.random` in MathUtils/Wander/NavMesh. Steering is built on the Vehicle/SteeringManager model [GitHub API; tarball] — [Mugen87/yuka](https://github.com/Mugen87/yuka), [npm: yuka](https://registry.npmjs.org/yuka)
- Behaviour trees: hard to scale, case-based and predictable. Added tasks have hidden interactions that only show in play — [Game Developer, "Indie AI Programming"](https://www.gamedeveloper.com/programming/indie-ai-programming-from-behaviour-trees-to-utility-ai), [Tom Looman](https://tomlooman.com/unreal-engine-utility-ai-part1/)
- BT theory: near-optimal BTs need a number of conditions that grows exponentially. It is unclear how utility should propagate through BT utility-fallback nodes — [arXiv 2008.11906](https://arxiv.org/pdf/2008.11906), [Colledanchise & Ögren](https://arxiv.org/pdf/1709.00084)
- Utility AI: priority and switching problems, and sequences are awkward to encode in scores. Mitigations are inertia, cooldowns and buckets — [Urho3D forum](https://discourse-urho3d.github.io/t/ai-utility-vs-behaviortrees/3092/), [Moonjump forum](https://moonjump.com/forum/game-dev/behavior-trees-feel-like-overkill-for-most-game-enemy-ai-anyone-else-just-using-utility-scoring-5792a2), [Game AI Pro ch. 9](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter09_An_Introduction_to_Utility_Theory.pdf)
- Mistreevous: CJS-only dist. Wall-clock default for waits unless `getDeltaTime` is supplied [tarball; README] — [mistreevous](https://github.com/nikkorn/mistreevous)
- XState: large (2.3 MB unpacked, all builds). Timer-based delayed transitions and random auto-IDs [npm registry; tarball] — [npm: xstate](https://registry.npmjs.org/xstate)
- BehaviorTree.js: beta release from Jan 2023. `Math.random` and `setTimeout` in lib. Licence not detected by GitHub [npm; GitHub API; tarball] — [Calamari/BehaviorTree.js](https://github.com/Calamari/BehaviorTree.js)
- GOAP/HTN JS packages have very low adoption (4–6 stars, ≤50 downloads/month) [npm search; GitHub API] — [npm search "goap"](https://registry.npmjs.org/-/v1/search?text=goap), [npm search "htn planner"](https://registry.npmjs.org/-/v1/search?text=htn+planner)

### Inferences
- Squadron tier (target assignment and pairing): this is an assignment problem. Score each ship-target pair and pick greedily, or do a small exhaustive or Hungarian match for few ships. GOAP or HTN would be overkill for "assign targets and posture from the mission objective" with a handful of ships.
- Pilot tier: a hand-written utility selector with buckets and a stickiness bonus follows the Game AI Pro recipe directly. An FSM library (robot3 is the lightest and deterministic) would only help if the mode transitions turn out to be rule-based rather than scored.
- Manoeuvre tier: keep the existing sim-predicted candidate search. No library found offers 6DoF Newtonian control better than predicting with the real sim.
- Overall lean (inference, not tested): a hand-written layer fits better. If a library is wanted, use Mistreevous with injected RNG and delta-time via a converted ESM, robot3 for an FSM, or Yuka's FuzzyModule. None is required.

### Gaps
- I did not test any library in Turnfighter, so integration effort and determinism under the game's seed are unverified.
- I did not confirm the practitioner recommendations specifically for turn-based games. Most sources discuss real-time NPCs.
