"""FastAPI application for the clothing production optimization MVP."""

from __future__ import annotations

import copy
import threading
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .data import create_sample_factory
from .models import (
    FactoryData,
    HealthResponse,
    Machine,
    MachineUpdate,
    ObjectiveWeights,
    OptimizeRequest,
    Order,
    OrderCreate,
    OrderUpdate,
    Resource,
    ResourceUpdate,
    Worker,
    WorkerUpdate,
)
from .optimizer import sma_optimize
from .results import build_result


app = FastAPI(
    title="Clothing Production Optimization API",
    version="1.0.0",
    description=(
        "SMA-based scheduling of workers, machines and resources with load equity, "
        "production equity and resource security reserves."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_lock = threading.RLock()
_factory: dict = create_sample_factory()
_latest_result: dict | None = None


def _find(items: list[dict], item_id: str, label: str) -> dict:
    for item in items:
        if item["id"] == item_id:
            return item
    raise HTTPException(status_code=404, detail=f"{label} '{item_id}' not found.")


def _validate_order_clothing(payload: OrderCreate) -> None:
    if not any(c["id"] == payload.clothing_type_id for c in _factory["clothing_types"]):
        raise HTTPException(
            status_code=422,
            detail=f"Unknown clothing type '{payload.clothing_type_id}'.",
        )


def _next_order_identity() -> tuple[str, str]:
    existing = {o["id"] for o in _factory["orders"]}
    number = 1
    while f"o{number:02d}" in existing:
        number += 1
    max_ref = 1000
    for order in _factory["orders"]:
        try:
            max_ref = max(max_ref, int(order["reference"].split("-")[-1]))
        except (ValueError, IndexError):
            continue
    return f"o{number:02d}", f"ORD-{max_ref + 1}"


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        service="clothing-production-optimizer",
        algorithm="Slime Mould Algorithm (SMA)",
        version="1.0.0",
    )


@app.get("/api/data", response_model=FactoryData)
def get_data() -> dict:
    with _lock:
        return copy.deepcopy(_factory)


@app.post("/api/orders", response_model=Order, status_code=201)
def create_order(payload: OrderCreate) -> dict:
    _validate_order_clothing(payload)
    with _lock:
        order_id, reference = _next_order_identity()
        order = {
            "id": order_id,
            "reference": reference,
            "customer": payload.customer,
            "clothing_type_id": payload.clothing_type_id,
            "quantity": payload.quantity,
            "due_day": payload.due_day,
            "status": "open",
        }
        _factory["orders"].append(order)
        return copy.deepcopy(order)


@app.put("/api/orders/{order_id}", response_model=Order)
def update_order(order_id: str, payload: OrderUpdate) -> dict:
    _validate_order_clothing(payload)
    with _lock:
        order = _find(_factory["orders"], order_id, "Order")
        order.update(
            {
                "customer": payload.customer,
                "clothing_type_id": payload.clothing_type_id,
                "quantity": payload.quantity,
                "due_day": payload.due_day,
                "status": payload.status,
            }
        )
        return copy.deepcopy(order)


@app.delete("/api/orders/{order_id}")
def delete_order(order_id: str) -> dict:
    with _lock:
        order = _find(_factory["orders"], order_id, "Order")
        _factory["orders"].remove(order)
        return {"ok": True, "id": order_id}


@app.put("/api/workers/{worker_id}", response_model=Worker)
def update_worker(worker_id: str, payload: WorkerUpdate) -> dict:
    with _lock:
        worker = _find(_factory["workers"], worker_id, "Worker")
        worker.update(payload.model_dump())
        return copy.deepcopy(worker)


@app.put("/api/machines/{machine_id}", response_model=Machine)
def update_machine(machine_id: str, payload: MachineUpdate) -> dict:
    with _lock:
        machine = _find(_factory["machines"], machine_id, "Machine")
        machine.update(payload.model_dump())
        return copy.deepcopy(machine)


@app.put("/api/resources/{resource_id}", response_model=Resource)
def update_resource(resource_id: str, payload: ResourceUpdate) -> dict:
    with _lock:
        resource = _find(_factory["resources"], resource_id, "Resource")
        resource.update(payload.model_dump())
        return copy.deepcopy(resource)


@app.put("/api/weights", response_model=ObjectiveWeights)
def update_weights(payload: ObjectiveWeights) -> dict:
    with _lock:
        _factory["weights"] = payload.model_dump()
        return copy.deepcopy(_factory["weights"])


@app.post("/api/optimize")
def run_optimization(request: OptimizeRequest) -> dict:
    global _latest_result
    with _lock:
        if not _factory["orders"]:
            raise HTTPException(status_code=400, detail="Create at least one order before optimizing.")
        snapshot = copy.deepcopy(_factory)

    try:
        run = sma_optimize(
            snapshot,
            iterations=request.iterations,
            population_size=request.population_size,
            seed=request.seed,
        )
        result = build_result(run, snapshot)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:  # keep the real failure visible during the MVP
        raise HTTPException(status_code=500, detail=f"Optimizer failed: {exc}") from exc

    result["factory_snapshot"] = {
        "orders": len(snapshot["orders"]),
        "workers": len(snapshot["workers"]),
        "machines": len(snapshot["machines"]),
        "resources": len(snapshot["resources"]),
    }
    with _lock:
        _latest_result = result
    return result


@app.get("/api/results")
def get_results() -> dict:
    with _lock:
        if _latest_result is None:
            raise HTTPException(
                status_code=404,
                detail="No optimization has been run yet. POST /api/optimize first.",
            )
        return copy.deepcopy(_latest_result)


@app.post("/api/reset")
def reset_factory() -> dict:
    global _factory, _latest_result
    with _lock:
        _factory = create_sample_factory()
        _latest_result = None
        return {"ok": True, "message": "Sample factory restored."}


# Serve a production frontend build when one exists (single-command demo).
_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if _dist.exists():
    app.mount("/assets", StaticFiles(directory=_dist / "assets"), name="assets")

    @app.get("/")
    def serve_frontend() -> FileResponse:
        return FileResponse(_dist / "index.html")

    @app.get("/{path:path}")
    def serve_spa(path: str) -> FileResponse:
        candidate = _dist / path
        if candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(_dist / "index.html")
