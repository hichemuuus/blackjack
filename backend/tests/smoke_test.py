"""Standalone smoke tests for the revised scheduling model.

Run from the backend directory (no pytest required):

    .venv/bin/python tests/smoke_test.py

The checks mirror the hard validation rules in the model document:
H_w > 0, B_r > 0, 0 < rho_r < 1, known references, eligible machines,
zero-demand orders, and all six hard constraints on a real run.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.data import create_sample_factory  # noqa: E402
from app.optimizer import sma_optimize  # noqa: E402
from app.results import build_result  # noqa: E402


def expect_value_error(label: str, factory: dict) -> None:
    try:
        sma_optimize(factory, iterations=5, population_size=5, seed=3)
    except ValueError as exc:
        print(f"PASS  {label}: {exc}")
        return
    raise AssertionError(f"{label}: expected ValueError, none raised")


def test_feasible_run() -> None:
    factory = create_sample_factory()
    run = sma_optimize(factory, iterations=40, population_size=16, seed=7)
    result = build_result(run, factory)

    assert all(c["satisfied"] for c in result["constraints"]), result["violations"]
    assert result["totals"]["produced_units"] > 0
    assert set(result["objective"]) == {
        "labor_cost",
        "experience_penalty",
        "overtime_charge",
        "production_reward",
        "load_equity",
        "production_equity",
        "security_penalty",
        "total",
    }
    assert len(result["history"]) == run["optimization"]["iterations"] + 1
    assert result["history"][-1]["best"] <= result["history"][0]["best"] + 1e-9
    print(
        "PASS  feasible run:",
        result["totals"]["produced_units"],
        "units,",
        result["totals"]["fulfillment_pct"],
        "% fill, objective",
        result["objective"]["total"],
    )


def test_zero_total_demand() -> None:
    factory = create_sample_factory()
    for order in factory["orders"]:
        order["quantity"] = 0

    result = build_result(sma_optimize(factory, seed=7), factory)
    assert result["totals"]["produced_units"] == 0
    assert all(p["fill_rate"] is None for p in result["production"])
    assert all(c["satisfied"] for c in result["constraints"])
    print("PASS  zero total demand: zero production, fill_rate is null, constraints pass")


def test_mixed_zero_demand() -> None:
    factory = create_sample_factory()
    factory["orders"][0]["quantity"] = 0

    result = build_result(sma_optimize(factory, iterations=20, population_size=10, seed=11), factory)
    zero = result["production"][0]
    assert zero["produced"] == 0 and zero["fill_rate"] is None
    assert result["data_validation"]["zero_demand_orders"] == [zero["reference"]]
    print("PASS  mixed zero-demand order excluded from production-equity spread")


def test_invalid_inputs() -> None:
    factory = create_sample_factory()
    factory["resources"][0]["security_ratio"] = 0.0
    expect_value_error("rho_r = 0 rejected", factory)

    factory = create_sample_factory()
    factory["resources"][0]["security_ratio"] = 1.0
    expect_value_error("rho_r = 1 rejected", factory)

    factory = create_sample_factory()
    factory["resources"][0]["available"] = 0
    expect_value_error("B_r = 0 rejected", factory)

    factory = create_sample_factory()
    factory["workers"][0]["max_hours_per_day"] = 0
    expect_value_error("H_w = 0 rejected", factory)

    factory = create_sample_factory()
    factory["orders"][0]["clothing_type_id"] = "missing"
    expect_value_error("unknown clothing type rejected", factory)

    factory = create_sample_factory()
    for machine in factory["machines"]:
        machine["operations"] = [op for op in machine["operations"] if op != "sewing"]
    expect_value_error("task without eligible machine rejected", factory)


def main() -> None:
    test_feasible_run()
    test_zero_total_demand()
    test_mixed_zero_demand()
    test_invalid_inputs()
    print("\nAll model smoke tests passed.")


if __name__ == "__main__":
    main()
