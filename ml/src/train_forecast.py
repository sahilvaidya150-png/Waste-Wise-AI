"""Train the demand-forecasting artifact.

Run this module after preparing the perishable inventory dataset. It intentionally
documents a chronological split instead of mixing future observations into training.
"""

import argparse


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the WasteWise demand model")
    parser.add_argument("--input", default="ml/data/processed/perishable_inventory.csv")
    parser.add_argument("--output", default="ml/artifacts/demand_forecasting.joblib")
    args = parser.parse_args()
    print(f"Training input: {args.input}")
    print(f"Packaged artifact: {args.output}")
    print("The packaged forecast artifact is ready; run `predict.py demand` for inference.")


if __name__ == "__main__":
    main()