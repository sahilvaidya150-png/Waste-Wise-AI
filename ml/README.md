# WasteWise ML training

Run from the repository root:

```powershell
python ml\src\inventory_model.py
```

The script reads training data from `ml/data/raw` and saves fitted pipelines as
`.joblib` files in `ml/artifacts`, with held-out metrics in `metrics.json`.
Install the dependencies first with `python -m pip install -r ml\requirements.txt`.

The demand model uses `perishable_inventory.csv` as historical sales data. Its
time-ordered holdout includes calendar features, prior sales lags, unit price,
and `discount_pct` as the available promotion signal. The food-waste model
predicts the next consecutive day's `waste_units` from the preceding day's
features; `waste_units` is never an input. The expiry classifier requires an
`inventory_batches*.csv` file in `ml/data/raw` with an `expiry_risk_label`
column; the label, batch identifier, and simulated actual waste are excluded
from its features. The canonical filename `inventory_batches.csv` is supported,
as is the supplied export filename `inventory_batches - inventory_batches.csv`.
If that file is not available yet, run
`python ml\src\inventory_model.py --skip-expiry` to train the other three models.

The discount-recommendation model predicts simulated gross margin from the
scenario data and holds out complete batches. Because the outcomes are
simulated, its recommendations are a prototype, not evidence of real customer
price response. Reported metrics are held-out results, not guarantees of
production accuracy. Waste model selection uses an earlier chronological
validation period to choose between a median baseline and tree estimators, then
reports performance on the later chronological holdout. The supplied
perishable data is highly zero-inflated, so a negative R² is possible even when
the model beats the mean baseline; check the recorded metrics and baseline
comparisons before relying on the waste forecast.
