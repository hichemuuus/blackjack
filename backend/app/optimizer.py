"""Slime Mould Algorithm (SMA) for the revised clothing scheduling model.

Encoding
--------
A slime-mould position is a vector in [0, 1]^D:

    [ q_1..q_O | p_1..p_O | pref_(1,1)..pref_(W,T) | phi_L | phi_P ]

* q_o       target fraction of order o's demand that the decoder should try to produce
* p_o       base priority of order o
* pref_wt   preference for assigning worker w to task t
* phi_L     load-equity pressure used by the decoder (0 = productivity first, 1 = fair shares)
* phi_P     production-equity pressure used by the decoder (0 = priority first, 1 = fill-rate equalisation)

The decoder turns a position into a feasible schedule. It enforces hard
constraints 1-6 by construction. All seven objective terms are then evaluated
from the decoded schedule. The two equity genes only shape *how* the decoder
allocates scarce capacity; they do not replace or bypass the objective terms.

Decoding assumptions (also documented in README):
* One working slot = `slot_hours` (0.5 h in the sample), so x_wtk is binary.
* Worker allocation is in whole slots; required task slots are rounded up.
* Machine allocation is greedy among eligible machines. Machines are
  interchangeable in the objective, so there is no machine-preference gene.
* Each order requests one clothing type, so y[o,c] reduces to y[o].
"""

from __future__ import annotations

import math
import random
import time
from dataclasses import dataclass


EPS = 1e-9


@dataclass
class AllocationPlan:
    units: int
    resource_used: list[float]
    machine_alloc: list[tuple[int, int, float]]  # (task, machine, slots)
    worker_alloc: list[tuple[int, int, int]]    # (worker, task, slots)


class ScheduleState:
    def __init__(self, ctx: "DecoderContext"):
        self.res_remaining = ctx.resource_available[:]
        self.resource_used = [0.0] * ctx.n_resources
        self.machine_remaining = ctx.machine_capacity_slots[:]
        self.used_slots = [0] * ctx.n_workers
        self.slot_task = [[-1] * ctx.n_slots for _ in range(ctx.n_workers)]
        self.worker_task_slots = [[0] * ctx.n_tasks for _ in range(ctx.n_workers)]
        self.task_slots = [0] * ctx.n_tasks
        self.z = [[0.0] * ctx.n_machines for _ in range(ctx.n_tasks)]
        self.produced = [0] * ctx.n_orders


class DecoderContext:
    def __init__(self, factory: dict):
        self.workers = factory["workers"]
        self.machines = factory["machines"]
        self.resources = factory["resources"]
        self.tasks = factory["tasks"]
        self.orders = factory["orders"]
        self.clothing_types = factory["clothing_types"]
        self.parameters = factory["parameters"]
        self.weights = factory["weights"]

        self.n_workers = len(self.workers)
        self.n_machines = len(self.machines)
        self.n_tasks = len(self.tasks)
        self.n_resources = len(self.resources)
        self.n_orders = len(self.orders)

        if self.n_workers == 0:
            raise ValueError("At least one worker is required.")
        if self.n_machines == 0:
            raise ValueError("At least one machine is required.")
        if self.n_tasks == 0:
            raise ValueError("At least one task is required.")

        self.horizon_days = int(self.parameters["horizon_days"])
        self.slots_per_day = int(self.parameters["slots_per_day"])
        self.slot_hours = float(self.parameters["slot_hours"])
        if self.horizon_days <= 0 or self.slots_per_day <= 0 or self.slot_hours <= 0:
            raise ValueError("horizon_days, slots_per_day and slot_hours must be positive.")

        self.n_slots = self.horizon_days * self.slots_per_day
        # Fill one hour-of-day across all days first, then the next hour, so a
        # worker's schedule is spread over the horizon instead of front-loaded.
        self.slot_order = [
            day * self.slots_per_day + s
            for s in range(self.slots_per_day)
            for day in range(self.horizon_days)
        ]

        self.worker_index = {w["id"]: i for i, w in enumerate(self.workers)}
        self.machine_index = {m["id"]: i for i, m in enumerate(self.machines)}
        self.task_index = {t["id"]: i for i, t in enumerate(self.tasks)}
        self.resource_index = {r["id"]: i for i, r in enumerate(self.resources)}
        self.clothing_index = {c["id"]: c for c in self.clothing_types}

        # H_w = regular hour capacity over the whole horizon. Validate H_w > 0.
        self.worker_hours_capacity: list[float] = []
        self.worker_regular_slots: list[float] = []
        for w in self.workers:
            hours = float(w["max_hours_per_day"]) * self.horizon_days
            if hours <= 0:
                raise ValueError(f"Worker {w['id']} has non-positive H_w.")
            self.worker_hours_capacity.append(hours)
            self.worker_regular_slots.append(hours / self.slot_hours)

        # L_m = machine usage time limit over the horizon, expressed in slots.
        self.machine_capacity_slots: list[float] = []
        for m in self.machines:
            hours = float(m["hours_per_day"]) * self.horizon_days
            if hours <= 0:
                raise ValueError(f"Machine {m['id']} has non-positive time capacity.")
            self.machine_capacity_slots.append(hours / self.slot_hours)

        self.task_slots_per_unit: list[float] = [
            float(t["duration_hours_per_unit"]) / self.slot_hours for t in self.tasks
        ]

        self.resource_available: list[float] = []
        self.security_stock: list[float] = []
        for r in self.resources:
            available = float(r["available"])
            rho = float(r["security_ratio"])
            if available <= 0:
                raise ValueError(f"Resource {r['id']} must have a positive capacity.")
            if not (0.0 < rho < 1.0):
                raise ValueError(f"Resource {r['id']} security ratio must satisfy 0 < rho < 1.")
            self.resource_available.append(available)
            self.security_stock.append(rho * available)

        self.tasks_by_clothing: dict[str, list[int]] = {}
        for ct in self.clothing_types:
            self.tasks_by_clothing[ct["id"]] = []
        for ti, t in enumerate(self.tasks):
            self.tasks_by_clothing.setdefault(t["clothing_type_id"], []).append(ti)
            for rid in t.get("resources", {}):
                if rid not in self.resource_index:
                    raise ValueError(f"Task {t['id']} references unknown resource {rid}.")

        self.order_tasks: list[list[int]] = []
        for oi, order in enumerate(self.orders):
            ct = order["clothing_type_id"]
            if ct not in self.clothing_index:
                raise ValueError(f"Order {order['id']} references unknown clothing type {ct}.")
            if order["quantity"] > 0 and not self.tasks_by_clothing.get(ct):
                raise ValueError(f"Clothing type {ct} has no tasks.")
            self.order_tasks.append(self.tasks_by_clothing.get(ct, []))

        self.eligible_machines: list[list[int]] = []
        for ti, t in enumerate(self.tasks):
            eligible = [
                mi for mi, m in enumerate(self.machines) if t["operation"] in m["operations"]
            ]
            if not eligible:
                raise ValueError(f"Task {t['id']} has no eligible machine.")
            self.eligible_machines.append(eligible)

        # Precomputed task-resource coefficients.
        self.task_resources: list[list[tuple[int, float]]] = []
        for t in self.tasks:
            self.task_resources.append(
                [(self.resource_index[rid], float(amount)) for rid, amount in t.get("resources", {}).items()]
            )

        # g_wt = max(0, delta_t - e_w). Sample values are 1..5 on the 0..10 scale.
        self.gap: list[list[float]] = []
        for w in self.workers:
            row = []
            for t in self.tasks:
                row.append(max(0.0, float(t["difficulty"]) - float(w["experience"])))
            self.gap.append(row)

        self.total_demand = sum(int(o["quantity"]) for o in self.orders)

        self.off_q = 0
        self.off_p = self.n_orders
        self.off_pref = 2 * self.n_orders
        self.off_fair_l = self.off_pref + self.n_workers * self.n_tasks
        self.off_fair_p = self.off_fair_l + 1
        self.dimension = self.off_fair_p + 1


def _clamp01(value: float) -> float:
    return 0.0 if value < 0.0 else 1.0 if value > 1.0 else value


def _reflect01(value: float) -> float:
    """Reflect an out-of-range SMA coordinate back into [0, 1].

    Clamping negative excursions to zero would wipe out production and
    fairness genes (zero means "produce nothing"). Reflection preserves the
    magnitude of the search step and is a standard bounded-SMA boundary rule.
    """
    for _ in range(3):
        if value < 0.0:
            value = -value
        elif value > 1.0:
            value = 2.0 - value
    return _clamp01(value)


def _worker_shares(
    ctx: DecoderContext,
    state: ScheduleState,
    planned: list[int],
    task_idx: int,
    need: int,
    pref: list[float],
    load_fairness: float,
) -> list[int] | None:
    """Allocate `need` slots of one task across workers.

    The fairness gene blends two behaviours:
      load_fairness = 0 -> concentrated on the most skilled/cheapest fit;
      load_fairness = 1 -> proportional to remaining regular capacity so that
      worker utilization u_w is spread fairly.
    """
    weights: list[float] = []
    free: list[int] = []
    for wi in range(ctx.n_workers):
        available = ctx.n_slots - state.used_slots[wi] - planned[wi]
        free.append(max(0, available))
        if available <= 0:
            weights.append(0.0)
            continue

        gap = ctx.gap[wi][task_idx]
        gap_norm = min(1.0, gap / 10.0)
        skill = 0.15 + 0.85 * (0.45 * pref[wi] + 0.55 * (1.0 - gap_norm))

        # At load_fairness = 0 the decoder concentrates work on the best
        # skill match (concentration exponent 10). At 1 it allocates in
        # proportion to H_w, which directly equalises u_w = hours / H_w.
        concentration = 1.0 + 9.0 * (1.0 - load_fairness)
        skill_part = (0.02 + skill) ** concentration
        capacity_part = ctx.worker_regular_slots[wi]
        weight = (1.0 - load_fairness) * skill_part + load_fairness * capacity_part
        weights.append(max(1e-6, weight))

    if sum(free) < need:
        return None

    counts = [0] * ctx.n_workers
    remaining = need
    # Proportional largest-remainder pass.
    active = [wi for wi in range(ctx.n_workers) if free[wi] > 0 and weights[wi] > 0]
    total_weight = sum(weights[wi] for wi in active)
    if total_weight <= 0:
        active = [wi for wi in range(ctx.n_workers) if free[wi] > 0]
        total_weight = float(len(active)) if active else 0.0
    if total_weight <= 0:
        return None

    for wi in active:
        share = int(math.floor(remaining * weights[wi] / total_weight))
        take = min(share, free[wi])
        counts[wi] = take
        free[wi] -= take
    allocated = sum(counts)
    remaining = need - allocated

    # Distribute the rounding remainder (usually < number of workers).
    while remaining > 0:
        candidates = [wi for wi in range(ctx.n_workers) if free[wi] > 0]
        if not candidates:
            return None
        wi = max(candidates, key=lambda i: weights[i] * (1.0 + free[i] / ctx.n_slots))
        counts[wi] += 1
        free[wi] -= 1
        remaining -= 1

    return counts


def _attempt(
    ctx: DecoderContext,
    state: ScheduleState,
    order_idx: int,
    units: int,
    pref: list[float],
    load_fairness: float,
) -> AllocationPlan | None:
    """Build a tentative feasible allocation for `units` of one order.

    The state is not mutated. If anything fails, the caller tries fewer units.
    """
    if units <= 0:
        return AllocationPlan(0, [0.0] * ctx.n_resources, [], [])

    order = ctx.orders[order_idx]
    task_idxs = ctx.order_tasks[order_idx]

    # Hard constraint 5: resource cap (security reserve is allowed but later
    # penalised in the objective).
    resource_used = [0.0] * ctx.n_resources
    for ti in task_idxs:
        for ri, amount in ctx.task_resources[ti]:
            resource_used[ri] += amount * units
    for ri, amount in enumerate(resource_used):
        if amount > state.res_remaining[ri] + EPS:
            return None

    # Round required worker/machine slots up to whole binary slots.
    slots_by_task: dict[int, int] = {}
    for ti in task_idxs:
        slots_by_task[ti] = int(math.ceil(ctx.task_slots_per_unit[ti] * units - EPS))

    # Hard constraints 3 and 4: eligible machines and machine time limits.
    machine_remaining = state.machine_remaining[:]
    machine_alloc: list[tuple[int, int, float]] = []
    for ti in sorted(task_idxs, key=lambda i: len(ctx.eligible_machines[i])):
        need = float(slots_by_task[ti])
        for mi in sorted(ctx.eligible_machines[ti], key=lambda m: -machine_remaining[m]):
            if need <= EPS:
                break
            take = min(need, machine_remaining[mi])
            if take > EPS:
                machine_alloc.append((ti, mi, take))
                machine_remaining[mi] -= take
                need -= take
        if need > EPS:
            return None

    # Hard constraints 1 and 2: one task per slot, workload coverage.
    total_slots = sum(slots_by_task.values())
    if sum(ctx.n_slots - state.used_slots[wi] for wi in range(ctx.n_workers)) < total_slots:
        return None

    planned = [0] * ctx.n_workers
    worker_alloc: list[tuple[int, int, int]] = []
    # Hardest tasks first so experience preferences matter for difficult work.
    for ti in sorted(task_idxs, key=lambda i: -ctx.tasks[i]["difficulty"]):
        need = slots_by_task[ti]
        counts = _worker_shares(ctx, state, planned, ti, need, pref, load_fairness)
        if counts is None:
            return None
        for wi, count in enumerate(counts):
            if count > 0:
                worker_alloc.append((wi, ti, count))
                planned[wi] += count

    return AllocationPlan(units, resource_used, machine_alloc, worker_alloc)


def _commit(ctx: DecoderContext, state: ScheduleState, order_idx: int, plan: AllocationPlan) -> None:
    for ri, amount in enumerate(plan.resource_used):
        if amount:
            state.res_remaining[ri] -= amount
            state.resource_used[ri] += amount

    for ti, mi, slots in plan.machine_alloc:
        state.z[ti][mi] += slots
        state.machine_remaining[mi] -= slots

    for wi, ti, count in plan.worker_alloc:
        start = state.used_slots[wi]
        for j in range(count):
            slot = ctx.slot_order[start + j]
            state.slot_task[wi][slot] = ti
        state.used_slots[wi] += count
        state.worker_task_slots[wi][ti] += count
        state.task_slots[ti] += count

    state.produced[order_idx] += plan.units


def _upper_bound(ctx: DecoderContext, state: ScheduleState, order_idx: int, cap: int) -> int:
    """A cheap optimistic bound; the actual attempt may still reject units."""
    task_idxs = ctx.order_tasks[order_idx]
    upper = max(0, cap)

    usage_per_unit = [0.0] * ctx.n_resources
    labor_slots_per_unit = 0.0
    for ti in task_idxs:
        labor_slots_per_unit += ctx.task_slots_per_unit[ti]
        for ri, amount in ctx.task_resources[ti]:
            usage_per_unit[ri] += amount

    for ri, amount in enumerate(usage_per_unit):
        if amount > 0:
            upper = min(upper, int(math.floor(state.res_remaining[ri] / amount + EPS)))

    if labor_slots_per_unit > 0:
        free_slots = sum(ctx.n_slots - state.used_slots[wi] for wi in range(ctx.n_workers))
        upper = min(upper, int(math.floor(free_slots / labor_slots_per_unit + EPS)))

    for ti in task_idxs:
        eligible_slots = sum(state.machine_remaining[mi] for mi in ctx.eligible_machines[ti])
        per_unit = ctx.task_slots_per_unit[ti]
        if per_unit > 0:
            upper = min(upper, int(math.floor(eligible_slots / per_unit + EPS)))
    return max(0, upper)


def _try_allocate(
    ctx: DecoderContext,
    state: ScheduleState,
    order_idx: int,
    cap: int,
    pref: list[float],
    load_fairness: float,
) -> int:
    upper = _upper_bound(ctx, state, order_idx, cap)
    if upper <= 0:
        return 0

    plan = _attempt(ctx, state, order_idx, upper, pref, load_fairness)
    if plan is not None:
        _commit(ctx, state, order_idx, plan)
        return upper

    lo, hi = 0, upper
    best_plan: AllocationPlan | None = None
    while lo < hi:
        mid = (lo + hi + 1) // 2
        candidate = _attempt(ctx, state, order_idx, mid, pref, load_fairness)
        if candidate is not None:
            lo = mid
            best_plan = candidate
        else:
            hi = mid - 1
    if lo > 0 and best_plan is not None:
        _commit(ctx, state, order_idx, best_plan)
        return lo
    return 0


def decode(position: list[float], ctx: DecoderContext) -> ScheduleState:
    state = ScheduleState(ctx)

    q_values = position[ctx.off_q:ctx.off_p]
    p_values = position[ctx.off_p:ctx.off_pref]
    pref = position[ctx.off_pref:ctx.off_fair_l]
    load_fairness = _clamp01(position[ctx.off_fair_l])
    production_fairness = _clamp01(position[ctx.off_fair_p])

    targets = []
    for oi, order in enumerate(ctx.orders):
        target = int(round(_clamp01(q_values[oi]) * int(order["quantity"])))
        targets.append(min(int(order["quantity"]), max(0, target)))

    remaining = targets[:]
    batch = [max(1, int(math.ceil(t / 8.0))) if t > 0 else 0 for t in targets]

    # Eight equity-aware allocation rounds. With phi_P = 0 the decoder behaves
    # like a priority list; with phi_P = 1 it repeatedly favours orders whose
    # fill rate lags the current maximum, producing balanced order fulfilment.
    for _ in range(8):
        active = [oi for oi in range(ctx.n_orders) if remaining[oi] > 0]
        if not active:
            break

        fills: dict[int, float] = {}
        for oi, order in enumerate(ctx.orders):
            demand = int(order["quantity"])
            if demand > 0:
                fills[oi] = state.produced[oi] / demand
        max_fill = max(fills.values()) if fills else 0.0

        def priority(oi: int) -> float:
            demand = int(ctx.orders[oi]["quantity"])
            fill = (state.produced[oi] / demand) if demand > 0 else 0.0
            return p_values[oi] + production_fairness * (max_fill - fill)

        active.sort(key=priority, reverse=True)
        moved = False
        for oi in active:
            units = _try_allocate(
                ctx,
                state,
                oi,
                min(remaining[oi], batch[oi]),
                pref,
                load_fairness,
            )
            if units > 0:
                remaining[oi] -= units
                moved = True
        if not moved:
            break

    return state


def evaluate_state(state: ScheduleState, ctx: DecoderContext) -> dict:
    """Compute all seven objective terms and the model's derived quantities."""
    w = ctx.weights

    labor_cost = 0.0
    experience_gap_slots = 0.0
    for wi in range(ctx.n_workers):
        hourly = float(ctx.workers[wi]["hourly_cost"])
        for ti in range(ctx.n_tasks):
            count = state.worker_task_slots[wi][ti]
            if count:
                labor_cost += count * ctx.slot_hours * hourly
                experience_gap_slots += count * ctx.gap[wi][ti]

    experience_penalty = float(w["alpha"]) * experience_gap_slots

    overtime_hours: list[float] = []
    for wi, count in enumerate(state.used_slots):
        hours = count * ctx.slot_hours
        overtime_hours.append(max(0.0, hours - ctx.worker_hours_capacity[wi]))
    overtime_charge = float(w["beta"]) * sum(overtime_hours)

    total_produced = sum(state.produced)
    production_reward = float(w["mu"]) * total_produced

    utilizations: list[float] = []
    for wi, count in enumerate(state.used_slots):
        hours = count * ctx.slot_hours
        utilizations.append(hours / ctx.worker_hours_capacity[wi])
    load_spread = (max(utilizations) - min(utilizations)) if utilizations else 0.0
    load_equity = float(w["eta_L"]) * load_spread

    fill_rates: list[float | None] = []
    for oi, order in enumerate(ctx.orders):
        demand = int(order["quantity"])
        fill_rates.append((state.produced[oi] / demand) if demand > 0 else None)
    defined_fills = [f for f in fill_rates if f is not None]
    production_spread = (max(defined_fills) - min(defined_fills)) if defined_fills else 0.0
    production_equity = float(w["eta_P"]) * production_spread

    security_amounts: list[float] = []
    security_ratios: list[float] = []
    for ri in range(ctx.n_resources):
        reserve = ctx.security_stock[ri]
        excess = max(0.0, state.resource_used[ri] - (ctx.resource_available[ri] - reserve))
        security_amounts.append(excess)
        security_ratios.append(excess / reserve if reserve > 0 else 0.0)
    security_penalty = float(w["gamma"]) * sum(security_ratios)

    terms = {
        "labor_cost": labor_cost,
        "experience_penalty": experience_penalty,
        "overtime_charge": overtime_charge,
        "production_reward": production_reward,
        "load_equity": load_equity,
        "production_equity": production_equity,
        "security_penalty": security_penalty,
    }
    terms["total"] = (
        labor_cost
        + experience_penalty
        + overtime_charge
        - production_reward
        + load_equity
        + production_equity
        + security_penalty
    )
    terms["total_produced"] = total_produced
    terms["experience_gap_slots"] = experience_gap_slots
    terms["overtime_hours"] = overtime_hours
    terms["utilizations"] = utilizations
    terms["load_spread"] = load_spread
    terms["fill_rates"] = fill_rates
    terms["production_spread"] = production_spread
    terms["security_amounts"] = security_amounts
    terms["security_ratios"] = security_ratios
    return terms


def _heuristic_position(
    ctx: DecoderContext,
    production_fairness: float,
    load_fairness: float,
    quantity_target: float = 0.85,
) -> list[float]:
    pos = [0.5] * ctx.dimension
    for oi in range(ctx.n_orders):
        pos[ctx.off_q + oi] = quantity_target
        pos[ctx.off_p + oi] = 0.5
    for wi in range(ctx.n_workers):
        for ti in range(ctx.n_tasks):
            gap = ctx.gap[wi][ti]
            pos[ctx.off_pref + wi * ctx.n_tasks + ti] = max(0.0, 1.0 - gap / 10.0)
    pos[ctx.off_fair_l] = load_fairness
    pos[ctx.off_fair_p] = production_fairness
    return pos


def sma_optimize(
    factory: dict,
    iterations: int = 60,
    population_size: int = 24,
    seed: int = 42,
) -> dict:
    started = time.perf_counter()
    ctx = DecoderContext(factory)

    if ctx.total_demand == 0:
        # Valid degenerate case: no production is required, fill rates are
        # undefined for zero-demand orders, and the objective is zero.
        empty_state = ScheduleState(ctx)
        metrics = evaluate_state(empty_state, ctx)
        return {
            "optimization": {
                "algorithm": "Slime Mould Algorithm (SMA)",
                "seed": seed,
                "iterations": 0,
                "population_size": 0,
                "runtime_seconds": round(time.perf_counter() - started, 3),
                "evaluations": 0,
                "initial_objective": 0.0,
                "best_objective": 0.0,
                "improvement_pct": 0.0,
                "note": "Total demand is zero; no optimization was necessary.",
            },
            "state": empty_state,
            "metrics": metrics,
            "history": [{"iteration": 0, "best": 0.0, "mean": 0.0}],
            "context": ctx,
        }

    rng = random.Random(seed)
    population = [
        _heuristic_position(ctx, production_fairness=0.85, load_fairness=0.80),
        _heuristic_position(ctx, production_fairness=0.15, load_fairness=0.15),
    ]
    while len(population) < population_size:
        population.append([rng.random() for _ in range(ctx.dimension)])

    evaluations = 0
    fitness: list[float] = []
    metrics: list[dict] = []
    for pos in population:
        m = evaluate_state(decode(pos, ctx), ctx)
        metrics.append(m)
        fitness.append(m["total"])
        evaluations += 1

    best_idx = min(range(len(population)), key=lambda i: fitness[i])
    best_pos = population[best_idx][:]
    best_fit = fitness[best_idx]
    best_metrics = metrics[best_idx]
    initial_best = best_fit

    history = [
        {
            "iteration": 0,
            "best": round(best_fit, 4),
            "mean": round(sum(fitness) / len(fitness), 4),
        }
    ]

    for it in range(iterations):
        order = sorted(range(population_size), key=lambda i: fitness[i])
        f_best = fitness[order[0]]
        f_worst = fitness[order[-1]]
        a = math.atanh(max(-0.999999, min(0.999999, 1.0 - (it + 1) / iterations)))
        b = 1.0 - it / iterations

        new_population: list[list[float]] = []
        new_fitness: list[float] = []
        new_metrics: list[dict] = []

        for i in range(population_size):
            p = math.tanh(abs(fitness[i] - f_best))
            vb = rng.uniform(-a, a)
            vc = rng.uniform(-b, b)

            denominator = f_best - f_worst
            if abs(denominator) < EPS:
                weight = 1.0
            else:
                ratio = (f_best - fitness[i]) / denominator
                ratio = min(1.0, max(1e-12, ratio))
                weight = 1.0 + rng.random() * math.log(ratio)
            weight = min(1.5, max(0.1, weight))

            idx_a = rng.randrange(population_size)
            idx_b = rng.randrange(population_size)
            candidate = population[i][:]
            for j in range(ctx.dimension):
                if rng.random() < p:
                    if rng.random() < vb:
                        value = best_pos[j] + vb * (
                            weight * population[idx_a][j] - population[idx_b][j]
                        )
                    else:
                        value = vc * population[i][j]
                else:
                    value = rng.random()
                candidate[j] = _reflect01(value)

            m = evaluate_state(decode(candidate, ctx), ctx)
            evaluations += 1
            # Elitist acceptance keeps the convergence history monotone.
            if m["total"] < fitness[i]:
                new_population.append(candidate)
                new_fitness.append(m["total"])
                new_metrics.append(m)
            else:
                new_population.append(population[i])
                new_fitness.append(fitness[i])
                new_metrics.append(metrics[i])

        population = new_population
        fitness = new_fitness
        metrics = new_metrics

        iteration_best = min(range(population_size), key=lambda i: fitness[i])
        if fitness[iteration_best] < best_fit:
            best_fit = fitness[iteration_best]
            best_pos = population[iteration_best][:]
            best_metrics = metrics[iteration_best]

        history.append(
            {
                "iteration": it + 1,
                "best": round(best_fit, 4),
                "mean": round(sum(fitness) / population_size, 4),
            }
        )

    runtime = time.perf_counter() - started
    best_state = decode(best_pos, ctx)
    best_metrics = evaluate_state(best_state, ctx)
    improvement = 0.0
    if abs(initial_best) > EPS:
        improvement = (initial_best - best_fit) / abs(initial_best) * 100.0

    return {
        "optimization": {
            "algorithm": "Slime Mould Algorithm (SMA)",
            "seed": seed,
            "iterations": iterations,
            "population_size": population_size,
            "runtime_seconds": round(runtime, 3),
            "evaluations": evaluations,
            "initial_objective": round(initial_best, 4),
            "best_objective": round(best_fit, 4),
            "improvement_pct": round(improvement, 2),
        },
        "state": best_state,
        "metrics": best_metrics,
        "history": history,
        "context": ctx,
    }
