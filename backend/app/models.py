"""Pydantic models for the production optimization API.

The objective weights follow `clothing-scheduling-model (1).md`:
alpha (experience), beta (overtime), mu (production reward),
eta_L (load equity), eta_P (production equity), gamma (resource security).
"""

from typing import Annotated, Literal

from pydantic import BaseModel, Field


OPERATIONS = Literal["cutting", "sewing", "printing", "washing", "finishing", "packing"]


class Worker(BaseModel):
    id: str
    name: str
    role: str
    # Model defines e_w in [0, 10]. The sample factory uses 1..5 for readability.
    experience: Annotated[int, Field(ge=0, le=10)]
    max_hours_per_day: Annotated[float, Field(gt=0, le=24)]
    hourly_cost: Annotated[float, Field(gt=0)]


class WorkerUpdate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    role: Annotated[str, Field(min_length=1, max_length=80)]
    experience: Annotated[int, Field(ge=0, le=10)]
    max_hours_per_day: Annotated[float, Field(gt=0, le=24)]
    hourly_cost: Annotated[float, Field(gt=0)]


class Machine(BaseModel):
    id: str
    name: str
    kind: str
    operations: list[OPERATIONS] = Field(min_length=1)
    hours_per_day: Annotated[float, Field(gt=0, le=24)]


class MachineUpdate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    kind: Annotated[str, Field(min_length=1, max_length=80)]
    operations: list[OPERATIONS] = Field(min_length=1)
    hours_per_day: Annotated[float, Field(gt=0, le=24)]


class Resource(BaseModel):
    id: str
    name: str
    unit: str
    available: Annotated[float, Field(gt=0)]
    security_ratio: Annotated[float, Field(gt=0, lt=1)]


class ResourceUpdate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    unit: Annotated[str, Field(min_length=1, max_length=20)]
    available: Annotated[float, Field(gt=0)]
    security_ratio: Annotated[float, Field(gt=0, lt=1)]


class Task(BaseModel):
    id: str
    clothing_type_id: str
    name: str
    operation: OPERATIONS
    duration_hours_per_unit: Annotated[float, Field(gt=0)]
    difficulty: Annotated[int, Field(ge=0, le=10)]
    resources: dict[str, float] = Field(default_factory=dict)


class ClothingType(BaseModel):
    id: str
    name: str
    description: str


class Order(BaseModel):
    id: str
    reference: str
    customer: str
    clothing_type_id: str
    quantity: Annotated[int, Field(ge=0)]
    due_day: Annotated[int, Field(ge=1)]
    status: Literal["open", "scheduled", "delivered"] = "open"


class OrderCreate(BaseModel):
    customer: Annotated[str, Field(min_length=1, max_length=80)]
    clothing_type_id: str
    quantity: Annotated[int, Field(ge=0, le=100000)]
    due_day: Annotated[int, Field(ge=1, le=365)]


class OrderUpdate(OrderCreate):
    status: Literal["open", "scheduled", "delivered"] = "open"


class ObjectiveWeights(BaseModel):
    alpha: Annotated[float, Field(ge=0)] = 1.0
    beta: Annotated[float, Field(ge=0)] = 18.0
    mu: Annotated[float, Field(ge=0)] = 50.0
    eta_L: Annotated[float, Field(ge=0)] = 4000.0
    eta_P: Annotated[float, Field(ge=0)] = 5000.0
    gamma: Annotated[float, Field(ge=0)] = 600.0


class FactoryParameters(BaseModel):
    horizon_days: Annotated[int, Field(ge=1, le=60)]
    slots_per_day: Annotated[int, Field(ge=1, le=48)]
    slot_hours: Annotated[float, Field(gt=0, le=24)]
    algorithm: str


class FactoryData(BaseModel):
    workers: list[Worker]
    machines: list[Machine]
    resources: list[Resource]
    tasks: list[Task]
    clothing_types: list[ClothingType]
    orders: list[Order]
    parameters: FactoryParameters
    weights: ObjectiveWeights


class OptimizeRequest(BaseModel):
    iterations: Annotated[int, Field(ge=5, le=400)] = 60
    population_size: Annotated[int, Field(ge=5, le=80)] = 24
    seed: Annotated[int, Field(ge=0, le=2**31 - 1)] = 42


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str
    algorithm: str
    version: str
