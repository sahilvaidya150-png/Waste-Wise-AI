"""Train and persist the WasteWise inventory models."""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
import warnings

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import ExtraTreesRegressor, RandomForestClassifier, RandomForestRegressor
from sklearn.dummy import DummyRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    r2_score,
    roc_auc_score,
)
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder


ML_DIR = Path(__file__).resolve().parents[1]
DEFAULT_DATA_DIR = ML_DIR / "data" / "raw"
DEFAULT_ARTIFACT_DIR = ML_DIR / "artifacts"
RANDOM_STATE = 42
TEST_SIZE = 0.2

DATA_FILES = {
    "calendar": "calendar.csv",
    "discount": "discount_scenarios_simulated - discount_scenarios_simulated.csv",
    "expiry": "inventory_batches.csv",
    "perishable": "perishable_inventory - perishable_inventory.csv",
    "products": "products - products.csv",
}


def _read_csv(data_dir: Path, filename: str) -> pd.DataFrame:
    path = data_dir / filename
    if not path.is_file() and filename == DATA_FILES["expiry"]:
        matches = sorted(data_dir.glob("*inventory_batches*.csv"))
        if len(matches) == 1:
            path = matches[0]
        elif len(matches) > 1:
            raise ValueError(
                "Multiple inventory batch CSV files found; provide exactly one "
                f"or rename the intended file to {filename!r}: {matches}"
            )
    if not path.is_file():
        raise FileNotFoundError(f"Required training data file not found: {path}")
    return pd.read_csv(path, low_memory=False)


def _preprocessor(features: pd.DataFrame) -> ColumnTransformer:
    numeric_columns = features.select_dtypes(include=["number"]).columns.tolist()
    categorical_columns = [
        column for column in features.columns if column not in numeric_columns
    ]
    transformers: list[tuple[str, Pipeline, list[str]]] = []
    if numeric_columns:
        transformers.append(
            (
                "numeric",
                Pipeline([("imputer", SimpleImputer(strategy="median"))]),
                numeric_columns,
            )
        )
    if categorical_columns:
        transformers.append(
            (
                "categorical",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("encoder", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                categorical_columns,
            )
        )
    if not transformers:
        raise ValueError("Training data has no usable feature columns.")
    return ColumnTransformer(transformers, remainder="drop")


def _chronological_split(
    frame: pd.DataFrame, date_column: str, test_size: float = TEST_SIZE
) -> tuple[pd.DataFrame, pd.DataFrame, pd.Timestamp]:
    dates = pd.Series(pd.to_datetime(frame[date_column]).dropna().unique()).sort_values()
    if len(dates) < 2:
        raise ValueError("At least two distinct dates are required for a time split.")
    split_index = min(max(int(len(dates) * (1 - test_size)), 1), len(dates) - 1)
    split_date = pd.Timestamp(dates.iloc[split_index])
    train = frame.loc[pd.to_datetime(frame[date_column]) < split_date].copy()
    test = frame.loc[pd.to_datetime(frame[date_column]) >= split_date].copy()
    if train.empty or test.empty:
        raise ValueError("Chronological split produced an empty train or test set.")
    return train, test, split_date


def _regression_metrics(actual: pd.Series, predicted: np.ndarray) -> dict[str, float]:
    return {
        "mae": float(mean_absolute_error(actual, predicted)),
        "rmse": float(np.sqrt(mean_squared_error(actual, predicted))),
        "r2": float(r2_score(actual, predicted)),
    }


def _save_model(
    artifact_dir: Path,
    filename: str,
    model: Pipeline,
    metadata: dict[str, Any],
) -> None:
    artifact_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": model, **metadata}, artifact_dir / filename)
    manifest_path = artifact_dir / "metrics.json"
    manifest: dict[str, Any] = {}
    if manifest_path.exists():
        with manifest_path.open(encoding="utf-8") as manifest_file:
            manifest = json.load(manifest_file)
    manifest[filename.removesuffix(".joblib")] = metadata
    with manifest_path.open("w", encoding="utf-8") as manifest_file:
        json.dump(manifest, manifest_file, indent=2, allow_nan=False)
        manifest_file.write("\n")


def train_demand_forecast(
    data_dir: Path = DEFAULT_DATA_DIR,
    artifact_dir: Path = DEFAULT_ARTIFACT_DIR,
) -> dict[str, Any]:
    """Train a next-day sales model using past sales, calendar, price, and promo data."""
    frame = _read_csv(data_dir, DATA_FILES["perishable"])
    required = {
        "product_id",
        "date",
        "category",
        "units_sold",
        "unit_price",
        "discount_pct",
    }
    missing = required.difference(frame.columns)
    if missing:
        raise ValueError(f"Demand data is missing required columns: {sorted(missing)}")

    frame["date"] = pd.to_datetime(frame["date"], errors="coerce")
    frame = frame.dropna(subset=["date", "units_sold"]).copy()
    frame = frame.sort_values(["product_id", "date"])
    sales = frame.groupby("product_id", sort=False)["units_sold"]
    frame["sales_lag_1"] = sales.shift(1)
    frame["sales_lag_7"] = sales.shift(7)
    frame["sales_mean_previous_7_days"] = sales.transform(
        lambda values: values.shift(1).rolling(window=7, min_periods=7).mean()
    )
    frame["month"] = frame["date"].dt.month
    frame["day_of_week"] = frame["date"].dt.dayofweek
    frame["day_of_year"] = frame["date"].dt.dayofyear
    frame["is_weekend"] = frame["day_of_week"].isin([5, 6]).astype(int)
    frame["promotion_active"] = frame["discount_pct"].gt(0).astype(int)
    frame = frame.dropna(
        subset=["sales_lag_1", "sales_lag_7", "sales_mean_previous_7_days"]
    )

    feature_columns = [
        "product_id",
        "category",
        "month",
        "day_of_week",
        "day_of_year",
        "is_weekend",
        "sales_lag_1",
        "sales_lag_7",
        "sales_mean_previous_7_days",
        "unit_price",
        "discount_pct",
        "promotion_active",
    ]
    train, test, split_date = _chronological_split(frame, "date")
    model = Pipeline(
        [
            ("preprocessor", _preprocessor(train[feature_columns])),
            (
                "regressor",
                RandomForestRegressor(
                    n_estimators=300,
                    min_samples_leaf=2,
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    model.fit(train[feature_columns], train["units_sold"])
    predictions = model.predict(test[feature_columns])
    metrics = _regression_metrics(test["units_sold"], predictions)
    metrics["lag_7_baseline_mae"] = float(
        mean_absolute_error(test["units_sold"], test["sales_lag_7"])
    )
    model.fit(frame[feature_columns], frame["units_sold"])
    metadata = {
        "task": "demand_forecasting",
        "target": "units_sold",
        "features": feature_columns,
        "horizon": "same-day sales, using only prior sales lags and known date/price/promotion",
        "split": "chronological by date",
        "split_date": split_date.date().isoformat(),
        "train_rows": int(len(train)),
        "test_rows": int(len(test)),
        "final_fit_rows": int(len(frame)),
        "metrics": metrics,
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    _save_model(artifact_dir, "demand_forecasting.joblib", model, metadata)
    return metadata


def train_expiry_risk(
    data_dir: Path = DEFAULT_DATA_DIR,
    artifact_dir: Path = DEFAULT_ARTIFACT_DIR,
) -> dict[str, Any]:
    """Train an expiry classifier without using its label as a model input."""
    frame = _read_csv(data_dir, DATA_FILES["expiry"])
    target = "expiry_risk_label"
    if target not in frame.columns:
        raise ValueError(f"Expiry data must contain the target column {target!r}.")
    frame = frame.dropna(subset=[target]).copy()
    excluded = {
        target,
        "batch_id",
        "inventory_batch_id",
        "record_id",
        "row_id",
        "waste_units_actual_simulated",
    }
    feature_columns = [column for column in frame.columns if column not in excluded]
    if not feature_columns:
        raise ValueError("Expiry data contains no usable features after excluding IDs.")
    X = frame[feature_columns]
    y = frame[target]
    class_counts = y.value_counts()
    test_rows = int(np.ceil(len(y) * TEST_SIZE))
    train_rows = len(y) - test_rows
    can_stratify = (
        class_counts.min() >= 2
        and test_rows >= len(class_counts)
        and train_rows >= len(class_counts)
    )
    stratify = y if can_stratify else None
    if stratify is None:
        warnings.warn(
            "Expiry labels include a class with fewer than two rows; using an "
            "unstratified random holdout.",
            RuntimeWarning,
            stacklevel=2,
        )
    train_x, test_x, train_y, test_y = train_test_split(
        X,
        y,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=stratify,
    )
    model = Pipeline(
        [
            ("preprocessor", _preprocessor(train_x)),
            (
                "classifier",
                RandomForestClassifier(
                    n_estimators=300,
                    min_samples_leaf=2,
                    class_weight="balanced_subsample",
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    model.fit(train_x, train_y)
    predictions = model.predict(test_x)
    metrics: dict[str, float] = {
        "accuracy": float(accuracy_score(test_y, predictions)),
        "balanced_accuracy": float(balanced_accuracy_score(test_y, predictions)),
        "weighted_f1": float(
            f1_score(test_y, predictions, average="weighted", zero_division=0)
        ),
    }
    classifier = model.named_steps["classifier"]
    if len(classifier.classes_) == 2 and test_y.nunique() == 2:
        positive_index = 1
        metrics["roc_auc"] = float(
            roc_auc_score(
                test_y,
                model.predict_proba(test_x)[:, positive_index],
                labels=classifier.classes_,
            )
        )
    model.fit(X, y)
    metadata = {
        "task": "expiry_risk_classification",
        "target": target,
        "features": feature_columns,
        "excluded_from_features": sorted(excluded.intersection(frame.columns)),
        "split": "stratified random holdout when class counts permit",
        "train_rows": int(len(train_x)),
        "test_rows": int(len(test_x)),
        "final_fit_rows": int(len(frame)),
        "class_counts": {str(label): int(count) for label, count in class_counts.items()},
        "metrics": metrics,
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    _save_model(artifact_dir, "expiry_risk.joblib", model, metadata)
    return metadata


def train_food_waste(
    data_dir: Path = DEFAULT_DATA_DIR,
    artifact_dir: Path = DEFAULT_ARTIFACT_DIR,
) -> dict[str, Any]:
    """Predict the next observed day's waste using only current-day inputs."""
    frame = _read_csv(data_dir, DATA_FILES["perishable"])
    required = {
        "product_id",
        "date",
        "category",
        "opening_stock",
        "units_received",
        "units_sold",
        "unit_price",
        "discount_pct",
        "days_to_expiry",
        "temperature_c",
        "waste_units",
        "stockout_flag",
    }
    missing = required.difference(frame.columns)
    if missing:
        raise ValueError(f"Perishable data is missing required columns: {sorted(missing)}")
    frame["date"] = pd.to_datetime(frame["date"], errors="coerce")
    frame = frame.dropna(subset=["date", "waste_units"]).copy()
    frame = frame.sort_values(["product_id", "date"])
    grouped = frame.groupby("product_id", sort=False)
    frame["target_date"] = grouped["date"].shift(-1)
    frame["next_day_waste_units"] = grouped["waste_units"].shift(-1)
    is_next_calendar_day = (
        frame["target_date"] - frame["date"] == pd.Timedelta(days=1)
    )
    frame = frame.loc[is_next_calendar_day].copy()
    if frame.empty:
        raise ValueError("No consecutive-day records are available to train the waste model.")
    frame["month"] = frame["date"].dt.month
    frame["day_of_week"] = frame["date"].dt.dayofweek
    frame["is_weekend"] = frame["day_of_week"].isin([5, 6]).astype(int)

    feature_columns = [
        "product_id",
        "category",
        "opening_stock",
        "units_received",
        "units_sold",
        "unit_price",
        "discount_pct",
        "days_to_expiry",
        "temperature_c",
        "stockout_flag",
        "month",
        "day_of_week",
        "is_weekend",
    ]
    if "waste_units" in feature_columns:
        raise AssertionError("The current or future waste target must not be an input feature.")
    train, test, split_date = _chronological_split(frame, "target_date")
    fit, validation, validation_date = _chronological_split(train, "target_date")
    candidates = {
        "median_baseline": DummyRegressor(strategy="median"),
        "random_forest_absolute_error": RandomForestRegressor(
            n_estimators=300,
            min_samples_leaf=10,
            criterion="absolute_error",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
        "extra_trees": ExtraTreesRegressor(
            n_estimators=300,
            min_samples_leaf=5,
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
    }
    validation_mae: dict[str, float] = {}
    for name, estimator in candidates.items():
        candidate = Pipeline(
            [
                ("preprocessor", _preprocessor(fit[feature_columns])),
                ("regressor", estimator),
            ]
        )
        candidate.fit(fit[feature_columns], fit["next_day_waste_units"])
        validation_mae[name] = float(
            mean_absolute_error(
                validation["next_day_waste_units"],
                candidate.predict(validation[feature_columns]),
            )
        )
    selected_model = min(validation_mae, key=validation_mae.get)
    model = Pipeline(
        [
            ("preprocessor", _preprocessor(train[feature_columns])),
            ("regressor", candidates[selected_model]),
        ]
    )
    model.fit(train[feature_columns], train["next_day_waste_units"])
    predictions = model.predict(test[feature_columns])
    metrics = _regression_metrics(test["next_day_waste_units"], predictions)
    metrics["mean_baseline_mae"] = float(
        mean_absolute_error(
            test["next_day_waste_units"],
            np.full(len(test), train["next_day_waste_units"].mean()),
        )
    )
    metrics["median_baseline_mae"] = float(
        mean_absolute_error(
            test["next_day_waste_units"],
            np.full(len(test), train["next_day_waste_units"].median()),
        )
    )
    model.fit(frame[feature_columns], frame["next_day_waste_units"])
    metadata = {
        "task": "food_waste_forecasting",
        "target": "next_day_waste_units",
        "features": feature_columns,
        "excluded_from_features": ["waste_units"],
        "horizon": "next observed calendar day; features are from the preceding day",
        "split": "chronological by target date",
        "split_date": split_date.date().isoformat(),
        "validation_split_date": validation_date.date().isoformat(),
        "model_selection": {
            "metric": "validation MAE",
            "selected_model": selected_model,
            "validation_mae_by_model": validation_mae,
        },
        "train_rows": int(len(train)),
        "test_rows": int(len(test)),
        "final_fit_rows": int(len(frame)),
        "metrics": metrics,
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    _save_model(artifact_dir, "food_waste.joblib", model, metadata)
    return metadata


def train_discount_recommendation(
    data_dir: Path = DEFAULT_DATA_DIR,
    artifact_dir: Path = DEFAULT_ARTIFACT_DIR,
) -> dict[str, Any]:
    """Prototype a discount selector by predicting simulated gross margin."""
    scenarios = _read_csv(data_dir, DATA_FILES["discount"])
    products = _read_csv(data_dir, DATA_FILES["products"])
    required = {
        "batch_id",
        "product_id",
        "days_to_expiry",
        "quantity_remaining",
        "discount_pct",
        "estimated_gross_margin_simulated",
    }
    missing = required.difference(scenarios.columns)
    if missing:
        raise ValueError(f"Discount scenario data is missing columns: {sorted(missing)}")
    if "product_id" not in products.columns:
        raise ValueError("Product data must contain the product_id column for the join.")
    product_columns = [
        column
        for column in ("product_id", "category", "selling_price", "unit_cost")
        if column in products.columns
    ]
    scenarios = scenarios.merge(
        products[product_columns],
        on="product_id",
        how="left",
        validate="many_to_one",
        suffixes=("", "_product"),
    )
    target = "estimated_gross_margin_simulated"
    feature_columns = [
        "product_id",
        "days_to_expiry",
        "quantity_remaining",
        "discount_pct",
        *[column for column in ("category", "selling_price", "unit_cost") if column in scenarios],
    ]
    scenarios = scenarios.dropna(subset=[target, "batch_id"]).copy()
    if scenarios["batch_id"].nunique() < 2:
        raise ValueError("At least two distinct batches are required for group holdout.")
    splitter = GroupShuffleSplit(
        n_splits=1, test_size=TEST_SIZE, random_state=RANDOM_STATE
    )
    train_indices, test_indices = next(
        splitter.split(scenarios[feature_columns], scenarios[target], groups=scenarios["batch_id"])
    )
    train = scenarios.iloc[train_indices]
    test = scenarios.iloc[test_indices]
    model = Pipeline(
        [
            ("preprocessor", _preprocessor(train[feature_columns])),
            (
                "regressor",
                RandomForestRegressor(
                    n_estimators=300,
                    min_samples_leaf=2,
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    model.fit(train[feature_columns], train[target])
    predictions = model.predict(test[feature_columns])
    model.fit(scenarios[feature_columns], scenarios[target])
    metadata = {
        "task": "discount_recommendation_prototype",
        "target": target,
        "features": feature_columns,
        "excluded_from_features": [
            "batch_id",
            "estimated_units_sold_simulated",
            "estimated_revenue_simulated",
            "estimated_gross_margin_simulated",
        ],
        "split": "group holdout by batch_id",
        "train_rows": int(len(train)),
        "test_rows": int(len(test)),
        "final_fit_rows": int(len(scenarios)),
        "train_batches": int(train["batch_id"].nunique()),
        "test_batches": int(test["batch_id"].nunique()),
        "metrics": _regression_metrics(test[target], predictions),
        "limitation": (
            "Scenario outcomes are simulated. This prototype is not evidence of "
            "real customer price response."
        ),
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    _save_model(artifact_dir, "discount_recommendation.joblib", model, metadata)
    return metadata


def train_all_models(
    data_dir: Path = DEFAULT_DATA_DIR,
    artifact_dir: Path = DEFAULT_ARTIFACT_DIR,
    include_expiry: bool = True,
) -> dict[str, dict[str, Any]]:
    """Train available models; expiry training requires inventory_batches.csv."""
    if include_expiry:
        expiry_path = data_dir / DATA_FILES["expiry"]
        if not expiry_path.is_file() and not list(
            data_dir.glob("*inventory_batches*.csv")
        ):
            raise FileNotFoundError(
                f"Cannot train all models: {expiry_path} is missing. "
                "Add inventory_batches.csv with expiry_risk_label or run with "
                "--skip-expiry to train the other three models."
            )
    trainers = [
        ("demand_forecasting", train_demand_forecast),
        ("food_waste_forecasting", train_food_waste),
        ("discount_recommendation", train_discount_recommendation),
    ]
    results = {
        name: trainer(data_dir=data_dir, artifact_dir=artifact_dir)
        for name, trainer in trainers
    }
    if include_expiry:
        results["expiry_risk_classification"] = train_expiry_risk(
            data_dir=data_dir, artifact_dir=artifact_dir
        )
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    parser.add_argument("--artifact-dir", type=Path, default=DEFAULT_ARTIFACT_DIR)
    parser.add_argument(
        "--skip-expiry",
        action="store_true",
        help="Train the other three models while inventory_batches.csv is unavailable.",
    )
    arguments = parser.parse_args()
    results = train_all_models(
        data_dir=arguments.data_dir,
        artifact_dir=arguments.artifact_dir,
        include_expiry=not arguments.skip_expiry,
    )
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()