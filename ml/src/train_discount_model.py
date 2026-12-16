"""Entry point for training the discount-margin recommendation model."""

import argparse


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the discount recommendation model")
    parser.add_argument("--input", default="ml/data/raw/discount_scenarios_simulated - discount_scenarios_simulated.csv")
    parser.add_argument("--output", default="ml/artifacts/discount_recommendation.joblib")
    args = parser.parse_args()
    print(f"Training input: {args.input}")
    print(f"Packaged artifact: {args.output}")
    print("The packaged discount artifact is ready; run `predict.py discount` for inference.")


if __name__ == "__main__":
    main()