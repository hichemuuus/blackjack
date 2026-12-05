import React from "react";
import {
  Badge,
  ProgressBar,
  Section,
  StatCard,
} from "../components/ui.jsx";
import {
  BoxIcon,
  ChartIcon,
  ClockIcon,
  FactoryIcon,
  MachineIcon,
  OrdersIcon,
  ShieldIcon,
  SparkIcon,
  WorkersIcon,
  ArrowRightIcon,
  AlertIcon,
} from "../components/Icons.jsx";
import {
  clothingName,
  factoryDemand,
  hours,
  machineCapacityByOperation,
  money,
  num,
  operationLabel,
  pct,
  regularCapacity,
  securityStock,
  sum,
  tasksForClothing,
  taskLaborPerUnit,
} from "../utils.js";

function resourceFullDemand(data) {
  const usage = {};
  for (const order of data.orders) {
    for (const task of tasksForClothing(data, order.clothing_type_id)) {
      for (const [resourceId, amount] of Object.entries(task.resources || {})) {
        usage[resourceId] = (usage[resourceId] || 0) + amount * order.quantity;
      }
    }
  }
  return usage;
}

export default function Dashboard({ data, results, onNavigate, stale }) {
  const days = data.parameters.horizon_days;
  const demand = factoryDemand(data);
  const machineCapacity = machineCapacityByOperation(data);
  const regular = regularCapacity(data);
  const machineDaily = sum(data.machines, (machine) => machine.hours_per_day);
  const resourceUsage = resourceFullDemand(data);
  const activeOrders = data.orders.filter((order) => order.quantity > 0);
  const totalUnits = sum(activeOrders, (order) => order.quantity);
  const resourcesAtRisk = data.resources
    .map((resource) => {
      const full = resourceUsage[resource.id] || 0;
      const reserve = securityStock(resource);
      return {
        ...resource,
        full,
        reserve,
        overHard: full > resource.available,
        overUsable: full > resource.available - reserve,
      };
    })
    .filter((resource) => resource.overUsable)
    .sort((a, b) => b.full / b.available - a.full / a.available);

  const operations = Object.keys(demand.byOperation)
    .map((operation) => ({
      operation,
      required: demand.byOperation[operation],
      capacity: machineCapacity[operation] || 0,
    }))
    .sort((a, b) => b.required - a.required);

  const bottleneck = [...operations].sort(
    (a, b) => b.required / (b.capacity || 1) - a.required / (a.capacity || 1),
  )[0];

  return (
    <div className="page-stack">
      <div className="hero-panel">
        <div className="hero-copy">
          <div className="eyebrow">
            <FactoryIcon size={14} /> BLACKJACK · 10-day horizon
          </div>
          <h1>Production control tower</h1>
          <p>
            Balance workers, machines and material reserves across five open orders. The revised
            SMA objective includes load equity, production equity and security-stock consumption.
          </p>
          <div className="hero-actions">
            <button className="button primary" onClick={() => onNavigate("optimization")}>
              <SparkIcon size={16} /> Run optimization
            </button>
            <button className="button ghost-light" onClick={() => onNavigate("configuration")}>
              Review factory data <ArrowRightIcon size={15} />
            </button>
          </div>
        </div>
        <div className="hero-facts">
          <div>
            <span>Algorithm</span>
            <strong>SMA</strong>
          </div>
          <div>
            <span>Slots</span>
            <strong>{data.parameters.slots_per_day * days}</strong>
          </div>
          <div>
            <span>Slot length</span>
            <strong>{data.parameters.slot_hours} h</strong>
          </div>
          <div>
            <span>Bottleneck</span>
            <strong>{bottleneck ? operationLabel(bottleneck.operation) : "—"}</strong>
          </div>
        </div>
      </div>

      <div className="stat-grid five">
        <StatCard
          icon={<WorkersIcon size={20} />}
          label="Workers"
          value={num(data.workers.length)}
          hint={`${num(sum(data.workers, (w) => w.max_hours_per_day), 1)} h/day regular capacity`}
          accent="blue"
        />
        <StatCard
          icon={<MachineIcon size={20} />}
          label="Machines"
          value={num(data.machines.length)}
          hint={`${num(machineDaily, 1)} h/day across ${num(new Set(data.machines.flatMap((m) => m.operations)).size)} operations`}
          accent="violet"
        />
        <StatCard
          icon={<OrdersIcon size={20} />}
          label="Active orders"
          value={num(activeOrders.length)}
          hint={`${num(totalUnits)} units requested`}
          accent="amber"
        />
        <StatCard
          icon={<BoxIcon size={20} />}
          label="Resources"
          value={num(data.resources.length)}
          hint={`${resourcesAtRisk.length} projected to enter reserve`}
          accent="emerald"
        />
        <StatCard
          icon={<ClockIcon size={20} />}
          label="Regular capacity"
          value={hours(regular)}
          hint={`${num(demand.laborHours, 0)} h of demand · ${days}-day horizon`}
          accent="rose"
        />
      </div>

      <div className="grid two-one">
        <Section
          title="Capacity & demand"
          subtitle="Estimated full-order workload against regular labour and machine time."
          actions={<Badge tone="slate">Before optimization</Badge>}
        >
          <div className="capacity-block">
            <div className="capacity-head">
              <div>
                <span className="muted-label">Labour demand</span>
                <strong>{num(demand.laborHours, 1)} h</strong>
              </div>
              <div className="capacity-head-right">
                <span>Regular {num(regular, 0)} h</span>
                <span className={demand.laborHours > regular ? "text-danger" : "text-success"}>
                  {demand.laborHours > regular
                    ? `+${num(demand.laborHours - regular, 1)} h beyond regular`
                    : `${num(regular - demand.laborHours, 1)} h spare`}
                </span>
              </div>
            </div>
            <ProgressBar
              value={demand.laborHours}
              max={Math.max(regular, demand.laborHours)}
              tone={demand.laborHours > regular ? "amber" : "emerald"}
              height={10}
              label="Estimated workload"
              sublabel={`${pct((demand.laborHours / Math.max(regular, 1)) * 100)} of regular hours`}
            />
          </div>

          <div className="operation-list">
            {operations.map((operation) => {
              const load = (operation.required / Math.max(operation.capacity, 1)) * 100;
              return (
                <div className="operation-row" key={operation.operation}>
                  <div className="operation-label">
                    <span className="operation-dot" />
                    {operationLabel(operation.operation)}
                  </div>
                  <div className="operation-bar">
                    <ProgressBar
                      value={operation.required}
                      max={Math.max(operation.capacity, operation.required)}
                      tone={load > 100 ? "rose" : load > 85 ? "amber" : "emerald"}
                      height={6}
                    />
                  </div>
                  <div className="operation-numbers">
                    <span>{num(operation.required, 1)} h</span>
                    <span className="muted">/ {num(operation.capacity, 0)} h</span>
                    <span className={load > 100 ? "text-danger" : "muted"}>{num(load, 0)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>

        <Section
          title="Factory pulse"
          subtitle="Where the plan is likely to be constrained."
          actions={<Badge tone={resourcesAtRisk.length ? "amber" : "emerald"}>{resourcesAtRisk.length ? "Watchlist" : "Clear"}</Badge>}
        >
          <div className="pulse-list">
            <div className="pulse-item">
              <div className="pulse-icon amber"><ClockIcon size={18} /></div>
              <div>
                <strong>Labour</strong>
                <span>
                  {demand.laborHours > regular
                    ? `${num(demand.laborHours - regular, 1)} h likely overtime at full demand`
                    : "Regular horizon capacity covers full demand"}
                </span>
              </div>
            </div>
            <div className="pulse-item">
              <div className="pulse-icon violet"><MachineIcon size={18} /></div>
              <div>
                <strong>{bottleneck ? operationLabel(bottleneck.operation) : "Machines"}</strong>
                <span>
                  {bottleneck
                    ? `${num(bottleneck.required, 1)} h required vs ${num(bottleneck.capacity, 0)} h available`
                    : "No machine demand"}
                </span>
              </div>
            </div>
            <div className="pulse-item">
              <div className="pulse-icon emerald"><ShieldIcon size={18} /></div>
              <div>
                <strong>Security reserves</strong>
                <span>
                  {resourcesAtRisk.length
                    ? `${resourcesAtRisk.length} resources may consume reserve stock at full demand`
                    : "No reserve pressure at full demand"}
                </span>
              </div>
            </div>
            {resourcesAtRisk.slice(0, 2).map((resource) => (
              <div className="pulse-item compact" key={resource.id}>
                <div className="pulse-icon rose"><AlertIcon size={18} /></div>
                <div>
                  <strong>{resource.name}</strong>
                  <span>
                    Full demand {num(resource.full, 1)} {resource.unit} · usable before reserve{" "}
                    {num(resource.available - resource.reserve, 1)} {resource.unit}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>

      {results ? (
        <Section
          title="Latest optimization"
          subtitle={stale ? "Configuration changed since this run; re-run to refresh." : `Generated ${results.optimization.algorithm} · seed ${results.optimization.seed}`}
          actions={
            <button className="button secondary small" onClick={() => onNavigate("results")}>
              Open results <ArrowRightIcon size={14} />
            </button>
          }
        >
          <div className="latest-grid">
            <div className="latest-primary">
              <span className="muted-label">Objective</span>
              <strong className={results.objective.total <= 0 ? "text-success" : ""}>
                {money(results.objective.total)}
              </strong>
              <span className="muted">
                {results.optimization.iterations} iterations · {results.optimization.evaluations} evaluations
              </span>
            </div>
            <div className="latest-metric">
              <span>Fulfilment</span>
              <strong>{pct(results.totals.fulfillment_pct)}</strong>
              <ProgressBar value={results.totals.fulfillment_pct} tone="emerald" height={5} />
            </div>
            <div className="latest-metric">
              <span>Load spread</span>
              <strong>{num(results.totals.load_spread, 3)}</strong>
              <small>u_max − u_min</small>
            </div>
            <div className="latest-metric">
              <span>Order spread</span>
              <strong>{num(results.totals.production_spread, 3)}</strong>
              <small>f_max − f_min</small>
            </div>
            <div className="latest-metric">
              <span>Overtime</span>
              <strong>{num(results.totals.overtime_hours, 1)} h</strong>
              <small>{results.totals.resources_in_reserve} resources in reserve</small>
            </div>
          </div>
        </Section>
      ) : (
        <div className="callout info">
          <span className="callout-icon"><ChartIcon size={20} /></span>
          <div>
            <strong>No optimization result yet</strong>
            <p>Review the sample factory, then run the SMA. Results will include all seven objective terms, fairness metrics and security-reserve consumption.</p>
          </div>
          <button className="button primary small" onClick={() => onNavigate("optimization")}>Optimize now</button>
        </div>
      )}

      <div className="grid two-one">
        <Section
          title="Open orders"
          subtitle="Each order requests one clothing type in this MVP."
          actions={
            <button className="button ghost small" onClick={() => onNavigate("configuration")}>
              Manage orders
            </button>
          }
        >
          <div className="table-wrap" tabIndex={0}>
            <table className="data-table compact-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Customer</th>
                  <th>Clothing</th>
                  <th className="num">Quantity</th>
                  <th className="num">Due day</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => (
                  <tr key={order.id}>
                    <td className="mono">{order.reference}</td>
                    <td>{order.customer}</td>
                    <td>{clothingName(data, order.clothing_type_id)}</td>
                    <td className="num">{num(order.quantity)}</td>
                    <td className="num">D{order.due_day}</td>
                    <td><Badge tone={order.quantity === 0 ? "slate" : "amber"}>{order.quantity === 0 ? "zero demand" : order.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Clothing mix" subtitle="Standard time and task count per family.">
          <div className="clothing-list">
            {data.clothing_types.map((clothing) => {
              const tasks = tasksForClothing(data, clothing.id);
              const labor = taskLaborPerUnit(data, clothing.id);
              const orderUnits = sum(
                data.orders.filter((order) => order.clothing_type_id === clothing.id),
                (order) => order.quantity,
              );
              return (
                <div className="clothing-card" key={clothing.id}>
                  <div className="clothing-card-head">
                    <div>
                      <strong>{clothing.name}</strong>
                      <span>{tasks.length} operations</span>
                    </div>
                    <Badge tone="blue">{num(orderUnits)} u</Badge>
                  </div>
                  <div className="clothing-card-meta">
                    <span><ClockIcon size={13} /> {num(labor, 2)} h/unit</span>
                    <span>{[...new Set(tasks.map((task) => task.operation))].map(operationLabel).join(" · ")}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
      </div>
    </div>
  );
}
