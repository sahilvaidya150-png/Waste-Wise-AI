import argparse
import json
from pathlib import Path

import joblib
import pandas as pd


ARTIFACT_NAMES = {
    "demand": "demand_forecasting.joblib",
    "waste": "food_waste.joblib",
    "discount": "discount_recommendation.joblib",
    "expiry": "expiry_risk.joblib",
}


def predict(task: str, features: dict, artifact_dir: str | Path | None = None) -> list[object]:
    if task not in ARTIFACT_NAMES:
        raise ValueError(f"Unknown task: {task}. Choose from {', '.join(ARTIFACT_NAMES)}")

    base_dir = Path(artifact_dir) if artifact_dir else Path(__file__).resolve().parents[1] / "artifacts"
    model = joblib.load(base_dir / ARTIFACT_NAMES[task])
    frame = pd.DataFrame([features])
    return model.predict(frame).tolist()


def main() -> None:
    parser = argparse.ArgumentParser(description="Run a WasteWise ML artifact")
    parser.add_argument("task", choices=ARTIFACT_NAMES)
    parser.add_argument("features", help="Feature values as a JSON object")
    parser.add_argument("--artifact-dir")
    args = parser.parse_args()
    features = json.loads(args.features)
    if not isinstance(features, dict):
        raise ValueError("features must be a JSON object")
    print(json.dumps(predict(args.task, features, args.artifact_dir)))


if __name__ == "__main__":
    main()