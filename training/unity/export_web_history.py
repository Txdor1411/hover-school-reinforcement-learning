"""Export logged training summaries for the interactive archive, in decision-step order."""

import argparse
import json
from itertools import pairwise
from pathlib import Path

from tensorboard.backend.event_processing.event_accumulator import EventAccumulator

HOVER_RUN = "f450-hover-20261201-012636"
V4_RUN = "f450-recovery-v4-parallel-20261203-0001"
ERROR = "Hover/Target error (m)"
SPEED = "Hover/Speed (m per s)"
PASS_RATE = "V4/Recent skill pass rate"
LESSON = "Environment/Lesson Number/recovery_stage"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("unity_artifacts", type=Path, help="Local artifacts/unity directory")
    args = parser.parse_args()
    saved = args.unity_artifacts / "evaluation/training-scalars.json"
    hover = json.loads(saved.read_text(encoding="utf-8"))[HOVER_RUN]
    speed = {e["step"]: e["value"] for e in hover[SPEED]}
    hover_rows = [
        [e["step"], round(e["value"] * 100, 5), round(speed[e["step"]], 6)] for e in hover[ERROR]
    ]
    events = EventAccumulator(
        str(args.unity_artifacts / "results" / V4_RUN / "F450RecoveryV4"),
        size_guidance={"scalars": 0},
    )
    events.Reload()
    lessons = {e.step: int(e.value) for e in events.Scalars(LESSON)}
    v4_rows = [
        [e.step, round(e.value * 100, 5), lessons[e.step]]
        for e in events.Scalars(PASS_RATE)
        if e.step in lessons
    ]
    for rows in (hover_rows, v4_rows):
        if not rows or any(a[0] >= b[0] for a, b in pairwise(rows)):
            raise ValueError("Expected distinct summaries in increasing step order")
    history = {
        "hover": {"run": HOVER_RUN, "tags": [ERROR, SPEED], "samples": hover_rows},
        "v4": {"run": V4_RUN, "tags": [PASS_RATE, LESSON], "samples": v4_rows},
    }
    output = Path(__file__).resolve().parents[2] / "web/src/training-records.json"
    output.write_text(json.dumps(history, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
