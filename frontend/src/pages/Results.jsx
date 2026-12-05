import React, { useMemo, useState } from "react";
import {
  Badge,
  EmptyState,
  ProgressBar,
  Section,
  StatCard,
} from "../components/ui.jsx";
import { ConvergenceChart, DailyLoadChart, MiniBars } from "../components/Charts.jsx";
import {
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  MachineIcon,
  OrdersIcon,
  ScaleIcon,
  ShieldIcon,
  SparkIcon,
  WorkersIcon,
  XIcon,
} from "../components/Icons.jsx";
import {
  dateTime,
  downloadJson,
  hours,
  money,
  num,
  operationLabel,
  pct,
} from "../utils.js";

const OBJECTIVE_TERMS = [
  { key: "labor_cost", label: "Labor cost", sign: "+", tone: "slate" },
  { key: "experience_penalty", label: "Experience penalty", sign: "+", tone: "amber" },
  { key: "overtime_charge", label: "Overtime charge", sign: "+", tone: "rose" },
  { key: "production_reward", label: "Production reward", sign: "−", tone: "emerald" },
  { key: "load_equity", label: "Load equity", sign: "+", tone: "blue" },
  { key: "production_equity", label: "Production equity", sign: "+", tone: "violet" },
  { key: "security_penalty", label: "Security penalty", sign: "+", tone: "amber" },
];

function SecurityBar({ resource }) {
  const available = Math.max(resource.available, 0.0001);
  const usable = Math.max(0, available - resource.security_stock);
  const usedPct = Math.min(100, (resource.used / available) * 100);
  return (
    <div className="security-bar-wrap" title={`${num(resource.used, 1)} of ${num(available, 1)} ${resource.unit} used`}>
      <div className="security-bar">
        <div className="security-usable" style={{ width: `${(usable / available) * 100}%` }} />
        <div className="security-reserve" style={{ width: `${(resource.security_stock / available) * 100}%` }} />
        <div className="security-marker" style={{ left: `${usedPct}%` }} />
      </div>
    </div>
  );
}

export default function Results({ results, data, onNavigate, stale, notify }) {
  const [search, setSearch] = useState("");
  const [showTasks, setShowTasks] = useState(false);

  const allAssignments = results?.assignments ?? [];
  const assignments = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return allAssignments;
    return allAssignments.filter((row) =>
      [row.worker_name, row.task_name, row.clothing_type_name, row.operation]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [allAssignments, search]);

  if (!results) {
    return (
      <div className="page-stack">
        <EmptyState
          icon={<SparkIcon size={30} />}
          title="No optimization result yet"
          text="Run the Slime Mould Algorithm to generate production quantities, worker allocations, machine utilization, equity metrics and security-reserve consumption."
          action={<button className="button primary" onClick={() => onNavigate("optimization")}>Go to optimization</button>}
        />
      </div>
    );
  }

  const { optimization, objective, totals, constraints, soft_constraints: softConstraints } = results;
  const feasible = constraints.every((constraint) => constraint.satisfied);
  const weights = results.parameters.weights;

  const satisfactionBadge = feasible
    ? <Badge tone="emerald" dot>All hard constraints satisfied</Badge>
    : <Badge tone="rose" dot>Hard-constraint violations</Badge>;

  return (
    <div className="page-stack">
      <div className="page-heading results-heading">
        <div>
          <div className="eyebrow"><SparkIcon size={14} /> SMA schedule · seed {optimization.seed}</div>
          <h1>Optimization results</h1>
          <p>
            Generated {dateTime(results.generated_at)} · {optimization.iterations} iterations · {num(optimization.evaluations)} evaluations · {optimization.runtime_seconds}s runtime.
          </p>
        </div>
        <div className="heading-actions">
          <button className="button secondary" onClick={() => downloadJson(`sma-run-${optimization.seed}.json`, results)}>
            <DownloadIcon size={16} /> Export JSON
          </button>
          <button className="button ghost" onClick={() => onNavigate("optimization")}>
            <ArrowRightIcon size={15} /> Re-run
          </button>
        </div>
      </div>

      {stale ? (
        <div className="callout warning">
          <span className="callout-icon"><ClockIcon size={20} /></span>
          <div>
            <strong>Factory data changed since this run</strong>
            <p>This schedule reflects the previous configuration. Re-run the optimization to refresh all values.</p>
          </div>
          <button className="button primary small" onClick={() => onNavigate("optimization")}>Re-run now</button>
        </div>
      ) : null}

      <div className="result-banner">
        <div className={`constraint-seal ${feasible ? "ok" : "bad"}`}>
          {feasible ? <CheckIcon size={22} /> : <XIcon size={22} />}
        </div>
        <div className="result-banner-copy">
          <strong>{feasible ? "Feasible production plan" : "Plan needs attention"}</strong>
          <span>
            {feasible
              ? `All six hard constraints pass. The decoder enforces them while SMA optimises the seven soft objective terms.`
              : `${results.violations.length} violation(s) detected. Inspect the constraint panel below.`}
          </span>
        </div>
        <div className="result-banner-badges">
          {satisfactionBadge}
          <Badge tone="blue">{optimization.algorithm}</Badge>
          <Badge tone="slate">slot = {results.parameters.slot_hours} h</Badge>
        </div>
      </div>

      <div className="stat-grid six">
        <StatCard icon={<SparkIcon size={20} />} label="Objective Z" value={money(objective.total)} hint={`${pct(optimization.improvement_pct)} better than initial best`} accent="blue" />
        <StatCard icon={<OrdersIcon size={20} />} label="Produced" value={`${num(totals.produced_units)} u`} hint={`${pct(totals.fulfillment_pct)} of ${num(totals.requested_units)} requested`} accent="emerald" />
        <StatCard icon={<ClockIcon size={20} />} label="Labour hours" value={hours(totals.labor_hours)} hint={`${hours(totals.overtime_hours)} overtime`} accent="amber" />
        <StatCard icon={<ScaleIcon size={20} />} label="Load spread" value={num(totals.load_spread, 3)} hint={`u_max − u_min · η_L ${num(weights.eta_L)}`} accent="violet" />
        <StatCard icon={<OrdersIcon size={20} />} label="Fill spread" value={num(totals.production_spread, 3)} hint={`f_max − f_min · η_P ${num(weights.eta_P)}`} accent="rose" />
        <StatCard icon={<ShieldIcon size={20} />} label="Reserve use" value={`${totals.resources_in_reserve} res.`} hint="resources consuming security stock" accent="emerald" />
      </div>

      <div className="grid two-one results-objective-grid">
        <Section title="Objective breakdown" subtitle="Z is minimised. The production reward is subtracted." actions={<Badge tone="blue">Z = {money(objective.total)}</Badge>}>
          <div className="objective-list">
            {OBJECTIVE_TERMS.map((term) => (
              <div className="objective-row" key={term.key}>
                <span className={`objective-dot tone-${term.tone}`} />
                <span className="objective-label">{term.label}</span>
                <span className={`objective-value ${term.key === "production_reward" ? "text-success" : ""}`}>
                  {term.sign} {money(objective[term.key], 2)}
                </span>
              </div>
            ))}
            <div className="objective-total-row">
              <span>Total objective Z</span>
              <strong>{money(objective.total, 2)}</strong>
            </div>
          </div>
          <div className="weight-strip">
            {Object.entries(weights).map(([key, value]) => (
              <span key={key}><em>{key}</em> {num(value)}</span>
            ))}
          </div>
        </Section>

        <Section title="Hard constraints" subtitle="Validated directly from the decoded binary slot schedule." actions={satisfactionBadge}>
          <div className="constraint-list">
            {constraints.map((constraint) => (
              <div className={`constraint-row ${constraint.satisfied ? "ok" : "bad"}`} key={constraint.id}>
                <span className="constraint-check">{constraint.satisfied ? <CheckIcon size={14} /> : <XIcon size={14} />}</span>
                <div>
                  <div className="constraint-name">
                    <strong>{constraint.id}. {constraint.name}</strong>
                    <code>{constraint.equation}</code>
                  </div>
                  <p>{constraint.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <Section
        title="Soft constraints → objective"
        subtitle="These are not pass/fail: each is priced by a configurable weight and therefore influences the search."
        actions={<Badge tone="violet">5 soft constraints</Badge>}
      >
        <div className="table-wrap" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Constraint</th>
                <th>Equation</th>
                <th className="num">Observed value</th>
                <th className="num">Weight</th>
                <th className="num">Objective cost</th>
              </tr>
            </thead>
            <tbody>
              {softConstraints.map((constraint) => (
                <tr key={constraint.id}>
                  <td className="mono">{constraint.id}</td>
                  <td><strong>{constraint.name}</strong><div className="cell-subtext">{constraint.note}</div></td>
                  <td><code className="inline-code">{constraint.equation}</code></td>
                  <td className="num">{num(constraint.value, 3)} <span className="muted">{constraint.unit}</span></td>
                  <td className="num">{num(constraint.weight, 2)}</td>
                  <td className="num">{money(constraint.cost, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="SMA convergence"
        subtitle="Best objective and population mean across iterations. Lower is better."
        actions={
          <div className="inline-badges">
            <Badge tone="slate">initial {money(optimization.initial_objective)}</Badge>
            <Badge tone="emerald">best {money(optimization.best_objective)}</Badge>
            <Badge tone="blue">{pct(optimization.improvement_pct)} improvement</Badge>
          </div>
        }
      >
        <ConvergenceChart history={results.history} />
      </Section>

      <Section title="Production quantities & order fill" subtitle="f_o = produced / requested; zero-demand orders have an undefined fill rate and are excluded from the spread." actions={<Badge tone="emerald">{pct(totals.fulfillment_pct)} overall fill</Badge>}>
        <div className="table-wrap" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Clothing</th>
                <th className="num">Requested</th>
                <th className="num">Produced</th>
                <th>Fill rate f<sub>o</sub></th>
                <th className="num">Due day</th>
              </tr>
            </thead>
            <tbody>
              {results.production.map((row) => (
                <tr key={row.order_id}>
                  <td className="mono">{row.reference}</td>
                  <td>{row.customer}</td>
                  <td>{row.clothing_type_name}</td>
                  <td className="num">{num(row.requested)}</td>
                  <td className="num"><strong>{num(row.produced)}</strong></td>
                  <td>
                    <div className="fill-cell">
                      <ProgressBar
                        value={row.fill_pct || 0}
                        tone={row.fill_pct === null ? "slate" : row.fill_pct >= 85 ? "emerald" : row.fill_pct >= 60 ? "blue" : "amber"}
                        height={6}
                      />
                      <span>{row.fill_pct === null ? "n/a" : pct(row.fill_pct)}</span>
                    </div>
                  </td>
                  <td className="num">D{row.due_day}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <div className="grid two-one">
        <Section title="Worker load & fairness" subtitle="u_w = hours worked / H_w. Overtime is hours above H_w." actions={<Badge tone="violet">spread {num(totals.load_spread, 4)}</Badge>}>
          <div className="table-wrap" tabIndex={0}>
            <table className="data-table compact-table">
              <thead>
                <tr>
                  <th>Worker</th>
                  <th className="num">Hours</th>
                  <th className="num">H<sub>w</sub></th>
                  <th>Utilization u<sub>w</sub></th>
                  <th className="num">Overtime</th>
                  <th className="num">Labour cost</th>
                </tr>
              </thead>
              <tbody>
                {[...results.worker_summary].sort((a, b) => b.utilization - a.utilization).map((worker) => (
                  <tr key={worker.worker_id}>
                    <td><strong>{worker.name}</strong><div className="cell-subtext">{worker.role}</div></td>
                    <td className="num">{num(worker.assigned_hours, 1)}</td>
                    <td className="num">{num(worker.hours_capacity, 1)}</td>
                    <td>
                      <div className="fill-cell">
                        <ProgressBar value={worker.utilization_pct} tone={worker.utilization_pct > 105 ? "amber" : worker.utilization_pct > 85 ? "emerald" : "blue"} height={6} />
                        <span>{pct(worker.utilization_pct)}</span>
                      </div>
                    </td>
                    <td className="num">{worker.overtime_hours > 0 ? <span className="text-danger">{num(worker.overtime_hours, 1)} h</span> : "—"}</td>
                    <td className="num">{money(worker.labor_cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Daily labour load" subtitle="Scheduled slots by day against regular daily capacity." actions={<Badge tone="blue">η_L {num(weights.eta_L)}</Badge>}>
          <DailyLoadChart days={results.daily_load} />
        </Section>
      </div>

      <Section
        title="Worker → task allocation"
        subtitle="Binary half-hour slots aggregated to hours. The sparkline shows the 10-day distribution."
        actions={
          <div className="table-tools">
            <input
              className="search-input"
              placeholder="Filter worker, task, clothing…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Badge tone="slate">{assignments.length} rows</Badge>
          </div>
        }
      >
        <div className="table-wrap tall" tabIndex={0}>
          <table className="data-table compact-table">
            <thead>
              <tr>
                <th>Worker</th>
                <th>Task</th>
                <th>Clothing</th>
                <th>Operation</th>
                <th className="num">Difficulty</th>
                <th className="num">Gap</th>
                <th className="num">Hours</th>
                <th>Daily distribution</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((row) => (
                <tr key={`${row.worker_id}-${row.task_id}`}>
                  <td><strong>{row.worker_name}</strong><div className="cell-subtext">{row.worker_role}</div></td>
                  <td>{row.task_name}</td>
                  <td>{row.clothing_type_name}</td>
                  <td><Badge tone="slate">{operationLabel(row.operation)}</Badge></td>
                  <td className="num">{row.difficulty}/10</td>
                  <td className="num"><span className={row.experience_gap > 0 ? "text-danger" : "muted"}>{num(row.experience_gap, 1)}</span></td>
                  <td className="num"><strong>{num(row.hours, 1)} h</strong></td>
                  <td><MiniBars values={row.daily_hours} max={8} /></td>
                </tr>
              ))}
              {assignments.length === 0 ? <tr><td colSpan="8" className="table-empty">No assignment matches this filter.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Machine utilization" subtitle="Assigned machine slots ÷ L_m. Machine choice is greedy among eligible assets; machines are interchangeable in the objective." actions={<Badge tone="violet">{num(totals.machine_hours, 1)} h assigned</Badge>}>
        <div className="machine-grid">
          {[...results.machine_utilization].sort((a, b) => b.utilization - a.utilization).map((machine) => (
            <div className="machine-card" key={machine.machine_id}>
              <div className="machine-card-head">
                <span className="machine-icon"><MachineIcon size={17} /></span>
                <div>
                  <strong>{machine.name}</strong>
                  <span>{machine.kind} · {machine.operations.map(operationLabel).join(", ")}</span>
                </div>
                <strong className={machine.utilization_pct > 95 ? "text-amber" : ""}>{pct(machine.utilization_pct)}</strong>
              </div>
              <ProgressBar value={machine.utilization_pct} tone={machine.utilization_pct > 95 ? "amber" : "violet"} height={6} />
              <div className="machine-card-meta">
                <span>{num(machine.assigned_hours, 1)} / {num(machine.capacity_hours, 1)} h</span>
                <span>{machine.tasks.length} tasks</span>
              </div>
              {machine.tasks.length > 0 ? (
                <div className="machine-task-list">
                  {machine.tasks.slice(0, 3).map((task) => (
                    <span key={task.task_id}>{task.task_name} · {num(task.hours, 1)}h</span>
                  ))}
                  {machine.tasks.length > 3 ? <span>+{machine.tasks.length - 3} more</span> : null}
                </div>
              ) : <span className="muted small">Idle</span>}
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Resource security reserves"
        subtitle="Hard cap B_r still applies. Consumption inside the striped reserve is soft and priced by γ v_r / S_r."
        actions={<Badge tone={totals.resources_in_reserve > 0 ? "amber" : "emerald"}>{totals.resources_in_reserve} reserves touched</Badge>}
      >
        <div className="table-wrap" tabIndex={0}>
          <table className="data-table resource-table">
            <thead>
              <tr>
                <th>Resource</th>
                <th className="num">B<sub>r</sub></th>
                <th className="num">Used</th>
                <th>Capacity & reserve</th>
                <th className="num">S<sub>r</sub></th>
                <th className="num">Reserve used</th>
                <th>Status</th>
                <th className="num">γ·v/S</th>
              </tr>
            </thead>
            <tbody>
              {[...results.resource_utilization].sort((a, b) => b.reserve_usage_pct - a.reserve_usage_pct).map((resource) => (
                <tr key={resource.resource_id}>
                  <td>
                    <strong>{resource.name}</strong>
                    <div className="cell-subtext">
                      ρ<sub>r</sub> {pct(resource.security_ratio * 100, 0)} · {num(resource.utilization_pct, 1)}% of capacity
                    </div>
                  </td>
                  <td className="num">{num(resource.available, 1)} {resource.unit}</td>
                  <td className="num">{num(resource.used, 1)} {resource.unit}</td>
                  <td><SecurityBar resource={resource} /></td>
                  <td className="num">{num(resource.security_stock, 1)} {resource.unit}</td>
                  <td className="num">
                    <strong className={resource.reserve_used > 0 ? "text-amber" : ""}>{num(resource.reserve_used, 1)}</strong>
                    <div className="cell-subtext">{num(resource.reserve_usage_pct, 0)}% of S<sub>r</sub></div>
                  </td>
                  <td>
                    <Badge tone={resource.security_status === "intact" ? "emerald" : resource.security_status === "reserve_exhausted" ? "rose" : "amber"}>
                      {resource.security_status.replace("_", " ")}
                    </Badge>
                  </td>
                  <td className="num">{money(resource.security_penalty, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="security-legend">
          <span><i className="legend-usable" /> Usable before reserve (B−S)</span>
          <span><i className="legend-reserve" /> Security stock S<sub>r</sub></span>
          <span><i className="legend-marker" /> Current consumption</span>
        </div>
      </Section>

      <Section
        title="Workload coverage"
        subtitle="Each task receives at least d_t·N_t slots; whole-slot rounding can over-cover by less than one slot per order-task."
        actions={<button className="button ghost small" onClick={() => setShowTasks((value) => !value)}>{showTasks ? "Hide" : "Show"} {results.task_workload.length} tasks</button>}
      >
        {showTasks ? (
          <div className="table-wrap" tabIndex={0}>
            <table className="data-table compact-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Clothing</th>
                  <th>Operation</th>
                  <th className="num">Units processed</th>
                  <th className="num">Required hours</th>
                  <th className="num">Assigned hours</th>
                  <th>Coverage</th>
                </tr>
              </thead>
              <tbody>
                {results.task_workload.map((task) => {
                  const coverage = task.required_hours > 0 ? (task.assigned_hours / task.required_hours) * 100 : 100;
                  return (
                    <tr key={task.task_id}>
                      <td><strong>{task.task_name}</strong><div className="cell-subtext mono">{task.task_id}</div></td>
                      <td>{task.clothing_type_name}</td>
                      <td><Badge tone="slate">{operationLabel(task.operation)}</Badge></td>
                      <td className="num">{num(task.units)}</td>
                      <td className="num">{num(task.required_hours, 1)}</td>
                      <td className="num">{num(task.assigned_hours, 1)}</td>
                      <td>
                        <Badge tone={coverage >= 99.9 ? "emerald" : "rose"}>{pct(coverage)}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="coverage-summary">
            <WorkersIcon size={18} />
            <span>{results.task_workload.length} task workloads covered · full detail available on demand.</span>
          </div>
        )}
      </Section>

      <div className="data-validation-footer">
        <div>
          <ShieldIcon size={16} />
          <span>Validation: H<sub>w</sub> &gt; 0 {results.data_validation.worker_capacity_positive ? "✓" : "✗"} · B<sub>r</sub> &gt; 0 {results.data_validation.resource_capacity_positive ? "✓" : "✗"} · 0 &lt; ρ<sub>r</sub> &lt; 1 {results.data_validation.security_ratios_valid ? "✓" : "✗"} · zero-demand orders: {results.data_validation.zero_demand_orders.length}</span>
        </div>
        <span>Model: revised 7-term objective · 6 hard constraints · 5 soft constraints</span>
      </div>
    </div>
  );
}
