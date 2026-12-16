import pandas as pd


def add_date_features(frame: pd.DataFrame, date_column: str) -> pd.DataFrame:
    prepared = frame.copy()
    dates = pd.to_datetime(prepared[date_column], errors="coerce")
    if dates.isna().any():
        raise ValueError(f"{date_column} contains invalid or missing dates")

    prepared["month"] = dates.dt.month
    prepared["day_of_week"] = dates.dt.dayofweek
    prepared["day_of_year"] = dates.dt.dayofyear
    prepared["is_weekend"] = (dates.dt.dayofweek >= 5).astype(int)
    return prepared