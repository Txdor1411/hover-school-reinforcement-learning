# Browser flight lab

[Play Hover School](https://txdor1411.github.io/hover-school-reinforcement-learning/). Choose a pilot and press **Send gust** to apply a 2 N horizontal force for 0.20 seconds. The recovery timer stops after 0.50 seconds continuously within 15 cm of the target at 0.10 m/s or slower. **Reset flight** restores the same starting state for all three pilots.

| Pilot | Training decisions | Original model |
|---|---:|---|
| Rookie | 9,972 | F450Hover, December 1 afternoon run |
| Hover | 150,095 | F450Hover, December 1 overnight run |
| Recovery V4 | 3,000,249 | F450RecoveryV4, December 3 parallel run |

Rookie and Hover are separate runs of the original hover task. V4 also observes heading and actual motor thrust and uses a different action mapping. Its curriculum includes pushes, tilted starts and drops. The three checkpoints show different capabilities and failure modes.

## Three.js flight spaces and training archive

This branch previews Wind Tunnel, Fjord Deck and Night Circuit. All three render the same ONNX-controlled flight. Use the arrow buttons to shift the hover target by 0.25 m, drag the view to orbit and press **Center camera** to restore its framing. The animated fans, water and circuit lights are scenery. The measured side gust comes from the flight simulator.

The archive replays recorded TensorBoard summaries. The hover run contributed 114 paired target-error and speed measurements from steps 92,160 through 150,016. Recovery V4 contributed 1,459 paired pass-rate and lesson measurements through step 2,998,272. Dotted vertical lines mark changes of lesson. Held-out trial results are reported separately below. **Fly final policy** loads the run's saved final checkpoint regardless of the chart cursor.

To refresh the bundled data with the ML-Agents Python environment, run `python training/unity/export_web_history.py <path-to-artifacts/unity>`. The archive includes the source run names and scalar tags.

Visual references include NASA's flow-visualization experiments, the cantilever at Stegastein and the Drone Champions League's illuminated aircraft and tracks. [NASA Glenn](https://www.grc.nasa.gov/www/K-12/airplane/tunvsmoke.html) · [Norwegian Scenic Routes](https://www.nasjonaleturistveger.no/en/our-designers2/architects/todd-saunders-og-tommie-wilhelmsen/) · [Drone Champions League](https://dronechampionsleague.com/game/game-features/)

## Running locally

Install Node 24, then run these commands from the repository root.

```sh
npm --prefix web ci
npm --prefix web run dev
```

For a static host, run `npm --prefix web run build` and serve `web/dist/` over HTTP. The build includes the models, fonts and WebAssembly runtime with relative asset paths. The browser requires no account, inference service or Unity installation.

## Flight model

ONNX Runtime Web runs the deterministic output of each saved Unity ML-Agents policy, including its learned normalization. The browser integrates the simulated aircraft every 20 ms, requests four actions every two steps, and holds those commands in between. The fixed starting offset is (0.08, 0.06, −0.07) m relative to a two-metre target, with a small initial tilt and pre-spun motors.

The TypeScript model follows the training simulator's estimated mass, inertia, thrust curve, motor lag and drag. It uses semi-implicit integration with a quaternion orientation, a ground-height cutoff and a six-metre flight boundary. Unity uses PhysX and individual collision shapes. Browser recovery times describe the browser simulation. The courtyard video shows the physical aircraft in flight. All reported policy measurements come from simulation.

## Welcome and aircraft display

The front page stages two package deliveries. **Straight to demo** opens manual flight. The scroll-controlled F450 assembly shows the battery, controller stack and motor leads. The final buttons open the lab and the [research preprint](../web/paper.html). The [four-page PDF](../web/public/hover-school-preprint.pdf) is typeset from the [self-contained LaTeX source](../web/public/preprint/main.tex). Compile it with Tectonic or run pdfLaTeX twice. The build page covers the physical aircraft and the Junior category win at Polihack Cluj-Napoca. The outdoor flight excerpt uses 00:20.25–00:28.25 of the team recording. The second clip on the build page shows manual flight in the fjord simulator. The training figures come from the Unity hover evaluation and the browser policy decision rate documented below. Pausing motion freezes the couriers and the camera choreography. The page uses still renders for devices without WebGL.

The welcome page, policy lab and flyable fjord share a web export of the assembled F450 frame with centre-mounted gear. It represents the preview aircraft. The motors and animated propellers are visual additions. [Model sources and licence](../web/public/model-credits.txt).

## Fly the fjord

Open `fjord.html` in the built site to pilot the simulated aircraft across a 284 × 270 m flight area. Select **Take off**, use WASD to move relative to the nose, Q/E to turn and R/F to climb or descend. Touch devices show equivalent controls. The chart gives the bearing and horizontal distance to a selected landing pad. Hold descend to land. The channel runs beneath a suspension bridge and links the lightkeeper’s island, fishing village and north lookout.

The manual controller uses damped, player-commanded velocity. The RL flight lab has its own entry and runs the saved ONNX policies. Terrain contact in the fjord uses the rendered heightfield triangles. Buildings, trees and the bridge use simplified collision volumes. The chase camera follows the aircraft through world space. A planar reflection pass renders the islands and structures into the water.

## Browser verification

Run the following inside `web/` after installing its dependencies.

```sh
npx playwright install chromium --only-shell
npm run check:flight
```

The check exercises the production build at a nested URL, model-load failure and retry, checkpoint switching, mobile layout, pause, gust and reset. It compares all four browser outputs with the original ONNX graphs on 12 fixed observation vectors per checkpoint. The largest observed absolute action difference was below 0.000001.

Six deterministic closed-loop trials use the same starting pose. Each pilot flies once in still air and once with a gust at 3.00 s, for up to 15 s. The Hover checkpoint averaged 3.87 cm of target error in the quiet trial and returned to the recovery region 1.94 s after the gust. V4 stayed aloft for both 15 s trials but did not satisfy the gust recovery threshold during the measured interval. These are single-pose comparisons.

The free-flight checks exercise a keyboard departure, pause and reset, touch steering and return to the RL lab on a nested production URL. A fixed-step check flies to and lands on each destination and crosses under the bridge.

## Unity evidence

The original Hover checkpoint completed 100 fresh-seed, 15-second still-air trials in Unity with mean target error of 3.94 cm. That experiment sampled policy actions. [Full hover trial data](results/hover-150095.json)

The December 11 V4 evaluation used the frozen 3,000,249-step checkpoint in the Unity training player, deterministic mean actions and seeds 4111 and 4112. Each seed contributed five trials at each stage. The first two stages last 20 seconds, the others 30 seconds. Later stages include the curriculum's 20% mixture of easier starts. The skill gate checks position, velocity, attitude, heading and rotation over the last five seconds. [Full V4 trial data](results/recovery-v4-3000249.json)

| V4 stage | Reached time limit | Passed final skill gate |
|---|---:|---:|
| Quiet hover | 10/10 | 6/10 |
| Vertical braking | 10/10 | 3/10 |
| Small pushes | 10/10 | 4/10 |
| Tilt and position | 10/10 | 1/10 |
| Large attitude | 10/10 | 0/10 |
| Full orientation | 7/10 | 0/10 |

The fixed controller parameters and held-out traces document simulation results. Learned policies still need separate tests for longer flights and any physical deployment.

## Credits

Unity ML-Agents and PyTorch supplied the training and export tools. ONNX Runtime Web executes the saved policies. Three.js renders the navigable fjord and the three policy spaces and supplies vector and quaternion math. The flight dynamics port, controls, telemetry and illustrated fjord view live in `web/src/`. The interface uses locally bundled Barlow Condensed and DM Sans from Fontsource. Codex assisted with the browser implementation, tests and evaluation.


Fjord terrain, island architecture and conifers are generated in the project. The cloud texture uses original ImageGen artwork made for this scene. The sky shader samples the clouds above the horizon. Poly Haven supplies the CC0 surface textures. [Wood Planks by Amal Kumar](https://polyhaven.com/a/wood_planks), [Aerial Grass Rock by Rob Tuytel](https://polyhaven.com/a/aerial_grass_rock), [Rock Face 03 by Dario Barresi and Rico Cilliers](https://polyhaven.com/a/rock_face_03).
