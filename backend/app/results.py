"""Transform an optimizer run into the JSON payload consumed by the dashboard."""

from __future__ import annotations

from datetime import datetime, timezone

from .optimizer import DecoderContext, ScheduleState


def _pct(value: float) -> float:
    return round(100.0 * value, 2)


def build_result(run: dict, factory: dict) -> dict:
    ctx: DecoderContext = run["context"]
    state: ScheduleState = run["state"]
    metrics: dict = run["metrics"]
    weights = ctx.weights
    days = ctx.horizon_days
    slot_hours = ctx.slot_hours

    task_units = [0] * ctx.n_tasks
    for oi in range(ctx.n_orders):
        for ti in ctx.order_tasks[oi]:
            task_units[ti] += state.produced[oi]

    # Per worker/task/day occupancy (x_wtk is binary in the decoder).
    day_hours = [
        [[0.0] * days for _ in range(ctx.n_tasks)] for _ in range(ctx.n_workers)
    ]
    for wi in range(ctx.n_workers):
        for slot in range(ctx.n_slots):
            ti = state.slot_task[wi][slot]
            if ti >= 0:
                day_hours[wi][ti][slot // ctx.slots_per_day] += slot_hours

    production = []
    for oi, order in enumerate(ctx.orders):
        demand = int(order["quantity"])
        produced = state.produced[oi]
        fill = (produced / demand) if demand > 0 else None
        production.append(
            {
                "order_id": order["id"],
                "reference": order["reference"],
                "customer": order["customer"],
                "clothing_type_id": order["clothing_type_id"],
                "clothing_type_name": ctx.clothing_index[order["clothing_type_id"]]["name"],
                "requested": demand,
                "produced": produced,
                "fill_rate": round(fill, 4) if fill is not None else None,
                "fill_pct": _pct(fill) if fill is not None else None,
                "due_day": order["due_day"],
                "status": order.get("status", "open"),
            }
        )

    assignments = []
    for wi, worker in enumerate(ctx.workers):
        for ti, task in enumerate(ctx.tasks):
            count = state.worker_task_slots[wi][ti]
            if count <= 0:
                continue
            hours = count * slot_hours
            assignments.append(
                {
                    "worker_id": worker["id"],
                    "worker_name": worker["name"],
                    "worker_role": worker["role"],
                    "task_id": task["id"],
                    "task_name": task["name"],
                    "operation": task["operation"],
                    "clothing_type_id": task["clothing_type_id"],
                    "clothing_type_name": ctx.clothing_index[task["clothing_type_id"]]["name"],
                    "hours": round(hours, 2),
                    "slots": count,
                    "daily_hours": [round(x, 2) for x in day_hours[wi][ti]],
                    "difficulty": task["difficulty"],
                    "experience_gap": round(ctx.gap[wi][ti], 2),
                }
            )
    assignments.sort(key=lambda a: (a["worker_id"], -a["hours"]))

    worker_summary = []
    for wi, worker in enumerate(ctx.workers):
        hours = state.used_slots[wi] * slot_hours
        capacity = ctx.worker_hours_capacity[wi]
        overtime = max(0.0, hours - capacity)
        labor_cost = 0.0
        gap_slots = 0.0
        for ti in range(ctx.n_tasks):
            count = state.worker_task_slots[wi][ti]
            if count:
                labor_cost += count * slot_hours * float(worker["hourly_cost"])
                gap_slots += count * ctx.gap[wi][ti]
        worker_summary.append(
            {
                "worker_id": worker["id"],
                "name": worker["name"],
                "role": worker["role"],
                "experience": worker["experience"],
                "hourly_cost": worker["hourly_cost"],
                "hours_capacity": round(capacity, 2),
                "assigned_hours": round(hours, 2),
                "utilization": round(hours / capacity, 4) if capacity > 0 else 0.0,
                "utilization_pct": _pct(hours / capacity) if capacity > 0 else 0.0,
                "overtime_hours": round(overtime, 2),
                "labor_cost": round(labor_cost, 2),
                "experience_gap_slots": round(gap_slots, 2),
                "daily_hours": [
                    round(sum(day_hours[wi][ti][d] for ti in range(ctx.n_tasks)), 2)
                    for d in range(days)
                ],
            }
        )

    machine_utilization = []
    for mi, machine in enumerate(ctx.machines):
        used_slots = sum(state.z[ti][mi] for ti in range(ctx.n_tasks))
        capacity_slots = ctx.machine_capacity_slots[mi]
        task_rows = []
        for ti, task in enumerate(ctx.tasks):
            if state.z[ti][mi] > 0:
                task_rows.append(
                    {
                        "task_id": task["id"],
                        "task_name": task["name"],
                        "clothing_type_name": ctx.clothing_index[task["clothing_type_id"]]["name"],
                        "hours": round(state.z[ti][mi] * slot_hours, 2),
                    }
                )
        machine_utilization.append(
            {
                "machine_id": machine["id"],
                "name": machine["name"],
                "kind": machine["kind"],
                "operations": machine["operations"],
                "capacity_hours": round(capacity_slots * slot_hours, 2),
                "assigned_hours": round(used_slots * slot_hours, 2),
                "utilization": round(used_slots / capacity_slots, 4) if capacity_slots > 0 else 0.0,
                "utilization_pct": _pct(used_slots / capacity_slots) if capacity_slots > 0 else 0.0,
                "tasks": task_rows,
            }
        )

    resource_utilization = []
    for ri, resource in enumerate(ctx.resources):
        available = ctx.resource_available[ri]
        used = state.resource_used[ri]
        reserve = ctx.security_stock[ri]
        excess = metrics["security_amounts"][ri]
        reserve_ratio = metrics["security_ratios"][ri]
        resource_utilization.append(
            {
                "resource_id": resource["id"],
                "name": resource["name"],
                "unit": resource["unit"],
                "available": round(available, 4),
                "used": round(used, 4),
                "remaining": round(max(0.0, available - used), 4),
                "utilization": round(used / available, 4),
                "utilization_pct": _pct(used / available),
                "security_ratio": resource["security_ratio"],
                "security_stock": round(reserve, 4),
                "usable_before_reserve": round(max(0.0, available - reserve), 4),
                "reserve_used": round(excess, 4),
                "reserve_remaining": round(max(0.0, reserve - excess), 4),
                "reserve_usage_pct": _pct(reserve_ratio),
                "security_penalty": round(float(weights["gamma"]) * reserve_ratio, 2),
                "security_status": (
                    "intact" if excess <= 1e-9 else
                    "reserve_used" if excess < reserve - 1e-9 else
                    "reserve_exhausted"
                ),
            }
        )

    daily_load = []
    for d in range(days):
        scheduled = 0.0
        for wi in range(ctx.n_workers):
            for slot in range(d * ctx.slots_per_day, (d + 1) * ctx.slots_per_day):
                if state.slot_task[wi][slot] >= 0:
                    scheduled += slot_hours
        regular_capacity = sum(float(w["max_hours_per_day"]) for w in ctx.workers)
        daily_load.append(
            {
                "day": d + 1,
                "scheduled_hours": round(scheduled, 2),
                "regular_capacity_hours": round(regular_capacity, 2),
                "utilization_pct": _pct(scheduled / regular_capacity) if regular_capacity > 0 else 0.0,
            }
        )

    # Hard constraints 1-6.
    max_tasks_per_slot = 0
    for wi in range(ctx.n_workers):
        for slot in range(ctx.n_slots):
            # slot_task stores exactly one task per slot by construction.
            max_tasks_per_slot = max(max_tasks_per_slot, 1 if state.slot_task[wi][slot] >= 0 else 0)

    coverage_violations = []
    total_required_slots = 0.0
    total_assigned_slots = 0.0
    for ti, task in enumerate(ctx.tasks):
        required = ctx.task_slots_per_unit[ti] * task_units[ti]
        assigned = float(state.task_slots[ti])
        total_required_slots += required
        total_assigned_slots += assigned
        if assigned + 1e-6 < required:
            coverage_violations.append(
                f"{task['name']}: {assigned:.2f} slots assigned < {required:.2f} required"
            )

    eligibility_violations = []
    for ti in range(ctx.n_tasks):
        eligible = set(ctx.eligible_machines[ti])
        for mi in range(ctx.n_machines):
            if state.z[ti][mi] > 1e-9 and mi not in eligible:
                eligibility_violations.append(f"{ctx.tasks[ti]['id']} on {ctx.machines[mi]['id']}")

    machine_overload = []
    machine_max_util = 0.0
    for mi, machine in enumerate(ctx.machines):
        used = sum(state.z[ti][mi] for ti in range(ctx.n_tasks))
        capacity = ctx.machine_capacity_slots[mi]
        util = used / capacity if capacity > 0 else 0.0
        machine_max_util = max(machine_max_util, util)
        if used > capacity + 1e-6:
            machine_overload.append(f"{machine['name']}: {used:.2f} > {capacity:.2f} slots")

    resource_overload = []
    resource_max_util = 0.0
    for ri, resource in enumerate(ctx.resources):
        used = state.resource_used[ri]
        available = ctx.resource_available[ri]
        util = used / available if available > 0 else 1.0
        resource_max_util = max(resource_max_util, util)
        if used > available + 1e-6:
            resource_overload.append(
                f"{resource['name']}: used {used:.2f}{resource['unit']} > {available:.2f}{resource['unit']}"
            )

    order_violations = []
    max_order_fill = 0.0
    for oi, order in enumerate(ctx.orders):
        demand = int(order["quantity"])
        produced = state.produced[oi]
        fill = produced / demand if demand > 0 else 0.0
        max_order_fill = max(max_order_fill, fill)
        if produced > demand:
            order_violations.append(f"{order['reference']}: produced {produced} > {demand}")

    constraints = [
        {
            "id": 1,
            "name": "One task at a time",
            "equation": "sum_t x[w,t,k] <= 1",
            "satisfied": max_tasks_per_slot <= 1,
            "detail": "Every worker occupies at most one task per slot (binary slot calendar).",
            "violations": 0 if max_tasks_per_slot <= 1 else 1,
        },
        {
            "id": 2,
            "name": "Workload coverage",
            "equation": "sum_{w,k} x[w,t,k] >= d_t * N_t",
            "satisfied": not coverage_violations,
            "detail": f"{total_assigned_slots:.1f} slots assigned vs {total_required_slots:.1f} required; whole-slot rounding over-covers slightly.",
            "violations": len(coverage_violations),
            "violation_details": coverage_violations[:5],
        },
        {
            "id": 3,
            "name": "Machine eligibility",
            "equation": "sum_{m in M_t} z[t,m] = sum_{w,k} x[w,t,k]",
            "satisfied": not eligibility_violations,
            "detail": "All machine allocations use only eligible machines for the operation.",
            "violations": len(eligibility_violations),
            "violation_details": eligibility_violations[:5],
        },
        {
            "id": 4,
            "name": "Machine time limit",
            "equation": "sum_t z[t,m] <= L_m",
            "satisfied": not machine_overload,
            "detail": f"Peak machine utilization {_pct(machine_max_util):.1f}% (limit 100%).",
            "violations": len(machine_overload),
            "violation_details": machine_overload[:5],
        },
        {
            "id": 5,
            "name": "Resource cap",
            "equation": "sum_t a[t,r] * N_t <= B_r",
            "satisfied": not resource_overload,
            "detail": f"Peak resource utilization {_pct(resource_max_util):.1f}% (hard cap 100%).",
            "violations": len(resource_overload),
            "violation_details": resource_overload[:5],
        },
        {
            "id": 6,
            "name": "Order limits",
            "equation": "0 <= y[o,c] <= q[o,c]",
            "satisfied": not order_violations,
            "detail": f"Highest order fill {_pct(max_order_fill):.1f}% (limit 100%).",
            "violations": len(order_violations),
            "violation_details": order_violations[:5],
        },
    ]
    violations = []
    for c in constraints:
        if not c["satisfied"]:
            violations.extend(c.get("violation_details", []) or [c["name"]])

    soft_constraints = [
        {
            "id": 7,
            "name": "Overtime",
            "equation": "s_w >= ell * sum_{t,k} x[w,t,k] - H_w, s_w >= 0",
            "value": round(sum(metrics["overtime_hours"]), 2),
            "unit": "overtime hours",
            "cost": round(metrics["overtime_charge"], 2),
            "weight": weights["beta"],
            "note": "Overtime hours are allowed but charged at beta per hour.",
        },
        {
            "id": 8,
            "name": "Experience gap",
            "equation": "alpha * sum g[w,t] * x[w,t,k]",
            "value": round(metrics["experience_gap_slots"], 2),
            "unit": "gap-slots",
            "cost": round(metrics["experience_penalty"], 2),
            "weight": weights["alpha"],
            "note": "Assigning a worker below task difficulty is allowed but penalised.",
        },
        {
            "id": 9,
            "name": "Load equity",
            "equation": "eta_L * (u_max - u_min)",
            "value": round(metrics["load_spread"], 4),
            "unit": "utilization spread",
            "cost": round(metrics["load_equity"], 2),
            "weight": weights["eta_L"],
            "note": "Utilization is hours worked / H_w, so capacities are compared fairly.",
        },
        {
            "id": 10,
            "name": "Production equity",
            "equation": "eta_P * (f_max - f_min)",
            "value": round(metrics["production_spread"], 4),
            "unit": "fill-rate spread",
            "cost": round(metrics["production_equity"], 2),
            "weight": weights["eta_P"],
            "note": "Orders with zero demand are excluded from f_min/f_max.",
        },
        {
            "id": 11,
            "name": "Resource security",
            "equation": "gamma * sum v_r / S_r",
            "value": round(sum(metrics["security_ratios"]), 4),
            "unit": "reserve fraction used",
            "cost": round(metrics["security_penalty"], 2),
            "weight": weights["gamma"],
            "note": "Dipping into the security stock S_r is allowed but penalised.",
        },
    ]

    total_produced = metrics["total_produced"]
    total_demand = ctx.total_demand
    labor_hours = sum(state.used_slots) * slot_hours
    total_regular_hours = sum(ctx.worker_hours_capacity)
    machine_hours = sum(state.z[ti][mi] for ti in range(ctx.n_tasks) for mi in range(ctx.n_machines)) * slot_hours
    machine_capacity_hours = sum(ctx.machine_capacity_slots) * slot_hours

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "optimization": run["optimization"],
        "parameters": {
            "horizon_days": ctx.horizon_days,
            "slots_per_day": ctx.slots_per_day,
            "slot_hours": ctx.slot_hours,
            "n_slots": ctx.n_slots,
            "weights": weights,
        },
        "objective": {
            "labor_cost": round(metrics["labor_cost"], 2),
            "experience_penalty": round(metrics["experience_penalty"], 2),
            "overtime_charge": round(metrics["overtime_charge"], 2),
            "production_reward": round(metrics["production_reward"], 2),
            "load_equity": round(metrics["load_equity"], 2),
            "production_equity": round(metrics["production_equity"], 2),
            "security_penalty": round(metrics["security_penalty"], 2),
            "total": round(metrics["total"], 2),
        },
        "totals": {
            "produced_units": total_produced,
            "requested_units": total_demand,
            "fulfillment_pct": _pct(total_produced / total_demand) if total_demand > 0 else 0.0,
            "labor_hours": round(labor_hours, 2),
            "regular_capacity_hours": round(total_regular_hours, 2),
            "overtime_hours": round(sum(metrics["overtime_hours"]), 2),
            "machine_hours": round(machine_hours, 2),
            "machine_capacity_hours": round(machine_capacity_hours, 2),
            "load_spread": round(metrics["load_spread"], 4),
            "production_spread": round(metrics["production_spread"], 4),
            "resources_in_reserve": sum(
                1 for r in resource_utilization if r["reserve_used"] > 1e-9
            ),
            "feasible": not violations,
        },
        "production": production,
        "assignments": assignments,
        "worker_summary": worker_summary,
        "machine_utilization": machine_utilization,
        "resource_utilization": resource_utilization,
        "daily_load": daily_load,
        "constraints": constraints,
        "soft_constraints": soft_constraints,
        "violations": violations,
        "history": run["history"],
        "task_workload": [
            {
                "task_id": task["id"],
                "task_name": task["name"],
                "operation": task["operation"],
                "clothing_type_name": ctx.clothing_index[task["clothing_type_id"]]["name"],
                "units": task_units[ti],
                "required_hours": round(
                    ctx.task_slots_per_unit[ti] * task_units[ti] * slot_hours, 2
                ),
                "assigned_hours": round(state.task_slots[ti] * slot_hours, 2),
            }
            for ti, task in enumerate(ctx.tasks)
        ],
        "data_validation": {
            "worker_capacity_positive": all(h > 0 for h in ctx.worker_hours_capacity),
            "resource_capacity_positive": all(b > 0 for b in ctx.resource_available),
            "security_ratios_valid": all(0.0 < r["security_ratio"] < 1.0 for r in ctx.resources),
            "zero_demand_orders": [
                o["reference"] for o in ctx.orders if int(o["quantity"]) == 0
            ],
            "total_demand": total_demand,
        },
    }
