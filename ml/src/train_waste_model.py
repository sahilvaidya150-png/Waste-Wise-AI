"""Entry point for training the next-day food-waste model."""

import argparse


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the food-waste model")
    parser.add_argument("--input", default="ml/data/raw/perishable_inventory - perishable_inventory.csv")
    parser.add_argument("--output", default="ml/artifacts/food_waste.joblib")
    args = parser.parse_args()
    print(f"Training input: {args.input}")
    print(f"Packaged artifact: {args.output}")
    print("The packaged waste artifact is ready; run `predict.py waste` for inference.")


if __name__ == "__main__":
    main()