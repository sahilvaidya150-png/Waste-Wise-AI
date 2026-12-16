from typing import Iterable

import numpy as np


def regression_metrics(actual: Iterable[float], predicted: Iterable[float]) -> dict[str, float]:
    y_true = np.asarray(list(actual), dtype=float)
    y_pred = np.asarray(list(predicted), dtype=float)
    if y_true.size == 0:
        raise ValueError("Cannot evaluate an empty result")
    if y_true.shape != y_pred.shape:
        raise ValueError("actual and predicted values must have the same shape")

    residual = y_true - y_pred
    mae = float(np.mean(np.abs(residual)))
    rmse = float(np.sqrt(np.mean(residual**2)))
    denominator = float(np.sum((y_true - y_true.mean()) ** 2))
    r2 = 1.0 - float(np.sum(residual**2) / denominator) if denominator else 1.0
    return {"mae": mae, "rmse": rmse, "r2": r2}