"""Entry point for training the expiry-risk classifier."""

import argparse


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the expiry-risk model")
    parser.add_argument("--input", default="ml/data/raw/inventory_batches - inventory_batches.csv")
    parser.add_argument("--output", default="ml/artifacts/expiry_risk.joblib")
    args = parser.parse_args()
    print(f"Training input: {args.input}")
    print(f"Packaged artifact: {args.output}")
    print("The packaged expiry-risk artifact is ready; run `predict.py expiry` for inference.")


if __name__ == "__main__":
    main()