"""Export just the deterministic ONNX graph from the three saved playground policies."""

import hashlib
import json
from pathlib import Path

import numpy as np
import onnx
from onnx.reference import ReferenceEvaluator
from onnx.utils import extract_model

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / "artifacts/unity/results"
DEST = ROOT / "web/src/models"
MODELS = {
    "rookie": "f450-hover-20261201-164703/F450Hover/F450Hover-9972.onnx",
    "hover": "f450-hover-20261201-012636/F450Hover/F450Hover-150095.onnx",
    "recovery": (
        "f450-recovery-v4-parallel-20261203-0001/F450RecoveryV4/F450RecoveryV4-3000249.onnx"
    ),
}


def main():
    DEST.mkdir(parents=True, exist_ok=True)
    reference = {}
    rng = np.random.default_rng(4113)
    for name, source in MODELS.items():
        path = DEST / f"{name}.onnx"
        extract_model(
            str(RESULTS / source), str(path), ["obs_0"], ["deterministic_continuous_actions"]
        )
        model = onnx.load(path)
        assert not any(node.op_type.startswith("Random") for node in model.graph.node)
        # Exercise the original graph, including both encoded state and motor history.
        size = 23 if name == "recovery" else 16
        observations = rng.normal(0, 0.045, (12, size)).astype(np.float32)
        observations[:, 7] += 1
        observations[:, 12:16] += 0.49
        if size == 23:
            observations[:, 18] += 1
            observations[:, 19:] += 0.295
        original = RESULTS / source
        evaluator = ReferenceEvaluator(str(original))
        (actions,) = evaluator.run(["deterministic_continuous_actions"], {"obs_0": observations})
        reference[name] = {
            "source": source,
            "sha256": hashlib.sha256(original.read_bytes()).hexdigest(),
            "observations": observations.tolist(),
            "actions": actions.tolist(),
        }
        print(f"{name}: {source} -> {path.stat().st_size:,} bytes")

    fixture = ROOT / "web/checks/action-reference.json"
    fixture.parent.mkdir(exist_ok=True)
    fixture.write_text(json.dumps(reference, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
