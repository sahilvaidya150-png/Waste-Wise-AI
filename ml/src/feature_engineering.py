from pathlib import Path
import json


def load_feature_schema(metrics_path: str | Path) -> dict[str, list[str]]:
    path = Path(metrics_path)
    metrics = json.loads(path.read_text(encoding="utf-8"))
    return {
        name: list(details.get("features", []))
        for name, details in metrics.items()
    }