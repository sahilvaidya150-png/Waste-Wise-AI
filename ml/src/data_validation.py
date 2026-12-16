from pathlib import Path

import pandas as pd


def require_columns(frame: pd.DataFrame, required: set[str]) -> None:
    missing = sorted(required.difference(frame.columns))
    if missing:
        raise ValueError(f"Missing required columns: {', '.join(missing)}")


def require_csv(path: str | Path, required: set[str]) -> pd.DataFrame:
    csv_path = Path(path)
    if not csv_path.is_file():
        raise FileNotFoundError(f"Dataset not found: {csv_path}")

    frame = pd.read_csv(csv_path)
    require_columns(frame, required)
    if frame.empty:
        raise ValueError(f"Dataset is empty: {csv_path}")
    return frame