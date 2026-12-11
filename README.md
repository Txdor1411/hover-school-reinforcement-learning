# Hover School — Reinforcement Learning

**A small flight school for a neural network.**

[**Visit Hover Flight School**](https://txdor1411.github.io/hover-school-reinforcement-learning/) · [Fly the fjord yourself](https://txdor1411.github.io/hover-school-reinforcement-learning/fjord.html) · [Test the trained pilots](https://txdor1411.github.io/hover-school-reinforcement-learning/lab.html)

Choose one of three trained neural pilots, send a side gust and measure how long it takes to settle back into a two-metre hover. The network runs in your browser and independently commands four simulated motors. The original hover policy averaged 3.94 cm from the target across 100 still-air Unity trials. The later recovery policy stayed airborne in 57 of 60 Unity trials and passed the final hover test in 14. [Read the methods and per-trial results](docs/browser-lab.md).

On the flight deck, choose **Hover** and press **Send gust**. Switch to **Recovery V4** to try the same disturbance with a different policy. In the fjord, select **Take off** to fly with the keyboard or touch controls.

The [preprint](https://txdor1411.github.io/hover-school-reinforcement-learning/paper.html) reports the simulation results. The [build and flight footage](https://txdor1411.github.io/hover-school-reinforcement-learning/build.html) show the physical aircraft Team CodeBlooded built for PoliHack. The Unity scenes and agent scripts are in the [training project](https://github.com/Txdor1411/Polihack-2026-V2/tree/83faa13e06c729c12d087ca9e3b95ae15bf50459/unity/HoverSchool/Assets/HoverSchool).

## Get started

Install [uv](https://docs.astral.sh/uv/getting-started/installation/) and Node.js 24, then run these commands from the repository root:

```sh
uv sync --locked --extra ml
uv run hover-school doctor --require-ml
npm --prefix web ci
npm --prefix web run dev
```

Open the local lab at `http://localhost:5173`. For the browser demo alone, only the two npm commands above are needed.

Open `Hover School Reinforcement Learning.code-workspace` in VS Code. The workspace selects `.venv`, recommends the Python and Ruff extensions, and includes tasks for setup, environment checks, formatting, and the web development server. Press **F5** to run the Python environment diagnostic.

## Development checks

```sh
uv run ruff check .
uv run ruff format --check .
uv run hover-school doctor --require-ml
npm --prefix web run build
```

GitHub Actions runs these checks on pushes and pull requests. Dependency versions are recorded in `uv.lock` and `web/package-lock.json`.

## What is included

| Path | Purpose |
|---|---|
| `src/hover_school/` | Installable Python package and environment diagnostic |
| `web/` | TypeScript simulator, three ONNX policies and browser checks |
| `configs/` | Unity ML-Agents hover and recovery training configurations |
| `hardware/` | Physical aircraft interface and validation notes |
| `artifacts/` | Local runs and checkpoints, excluded from Git |
| `docs/technical-brief.md` | Simulation and inference contract |
| `docs/roadmap.md` | Milestones and the first implementation tasks |
| `.vscode/` | Editor, task, and debugger configuration |

## Learning environment

The optional `ml` dependency set provides NumPy, Gymnasium, PyTorch, and Matplotlib. PyTorch uses the CPU wheel index on Windows and Linux for a lightweight, consistent starting environment. CUDA training is not configured. Choose and lock a GPU setup once the actual training workload and target machine are known.

The saved policies were trained with PPO in Unity ML-Agents. [Simulation and inference details](docs/technical-brief.md).

## The intended experience

- **Checkpoint time machine:** compare an early policy with later training stages.
- **Gust challenge:** introduce a simulated disturbance and inspect recovery.
- **Failure museum:** show real failed runs, the diagnosis, and what changed.
- **Reality bridge:** map the learned controller to the custom quadcopter and report measured transfer results when available.

The project is being prepared for [Hack Club's Northern Challenge](https://fjording.hackclub.com/hackathon). See the [roadmap](docs/roadmap.md) for scope and [experiment template](docs/experiment-template.md) for recording evidence.
