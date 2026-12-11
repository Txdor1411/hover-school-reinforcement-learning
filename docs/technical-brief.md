# Simulation and inference contract

The project uses PPO in Unity ML-Agents. The browser runs each saved policy's deterministic ONNX output with its original observation normalization. The simulator integrates motion at 50 Hz and requests a new action at 25 Hz.

| Contract | Hover and Rookie | Recovery V4 |
|---|---|---|
| Input | Body-frame displacement / 2, velocity / 3, world up, angular velocity / 6, four previous throttle commands | Body-frame displacement / 5, velocity / 5, world up, angular velocity / 10, four previous commands, body-frame target forward and four actual thrust fractions |
| Observation count | 16 | 23 |
| Output | Four adjustments of up to ±0.18 about nominal hover throttle | Four thrust requests from zero through hover thrust to full model thrust |
| Training task | Hold position in still air, 15 s | Hover, brake and recover from disturbances and attitude changes across six lessons of 20 or 30 s |
| Training configuration | [Hover PPO](../configs/unity/f450-hover.yaml) | [Recovery V4 PPO](../configs/unity/f450-recovery-v4.yaml) |

Motor order is front-left, front-right, back-right, back-left. The browser models gravity, estimated 0.80 kg mass, motor lag, four off-centre thrust points and body-axis drag. Each pilot receives the same starting state and gust. The browser uses its own rigid-body integration and range boundary. ONNX action parity, six browser closed-loop comparisons and the separate held-out Unity results are described in the [flight lab report](browser-lab.md).

The compact browser graphs retain the learned weights. The [export script](../training/unity/export_web_models.py) extracts the deterministic output and generates reference actions from the original ONNX files, given access to the saved run archive. The packaged models and reference fixture are sufficient to build and check this release.

The [courtyard footage](https://txdor1411.github.io/hover-school-reinforcement-learning/build.html#flight-footage) shows the team's physical quadcopter in flight. All learned-policy measurements come from simulation. Calibration and integration of the policies with the flight controller remain open.
