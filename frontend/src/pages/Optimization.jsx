import React, { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Field,
  KeyValue,
  ProgressBar,
  Section,
  Spinner,
} from "../components/ui.jsx";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  MachineIcon,
  PlayIcon,
  ScaleIcon,
  ShieldIcon,
  SparkIcon,
} from "../components/Icons.jsx";
import {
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
} from "../utils.js";

const WEIGHT_FIELDS = [
  { key: "alpha", symbol: "α", label: "Experience penalty", short: "alpha", hint: "Cost per slot per experience-gap point." },
  { key: "beta", symbol: "β", label: "Overtime charge", short: "beta", hint: "Cost per overtime hour." },
  { key: "mu", symbol: "μ", label: "Production reward", short: "mu", hint: "Reward per produced unit (subtracted from Z)." },
  { key: "eta_L", symbol: "η_L", label: "Load equity", short: "eta_L", hint: "Cost per unit of u_max − u_min." },
  { key: "eta_P", symbol: "η_P", label: "Production equity", short: "eta_P", hint: "Cost per unit of f_max − f_min." },
  { key: "gamma", symbol: "γ", label: "Resource security", short: "gamma", hint: "Cost per full security-stock reserve consumed." },
];

export default function Optimization({ data, results, busy, onRun, onSaveWeights, onNavigate, stale, notify }) {
  const [params, setParams] = useState({ iterations: 60, population_size: 24, seed: 42 });
  const [weights, setWeights] = useState({ ...data.weights });
  const [savingWeights, setSavingWeights] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    setWeights({ ...data.weights });
  }, [data.weights]);

  useEffect(() => {
    if (!busy) {
      setElapsed(0);
      return undefined;
    }
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 100);
    return () => window.clearInterval(timer);
  }, [busy]);

  const demand = useMemo(() => factoryDemand(data), [data]);
  const regular = regularCapacity(data);
  const capacity = machineCapacityByOperation(data);
  const operations = Object.entries(demand.byOperation)
    .map(([operation, required]) => ({
      operation,
      required,
      capacity: capacity[operation] || 0,
      load: required / Math.max(capacity[operation] || 1, 1),
    }))
    .sort((a, b) => b.load - a.load);
  const bottleneck = operations[0];
  const evaluations = (Number(params.population_size) || 0) * (Number(params.iterations) + 1);

  const resourceDemand = useMemo(() => {
    const usage = {};
    for (const order of data.orders) {
      for (const task of tasksForClothing(data, order.clothing_type_id)) {
        for (const [resourceId, amount] of Object.entries(task.resources || {})) {
          usage[resourceId] = (usage[resourceId] || 0) + amount * order.quantity;
        }
      }
    }
    return data.resources
      .map((resource) => ({
        ...resource,
        full: usage[resource.id] || 0,
        reserve: securityStock(resource),
      }))
      .filter((resource) => resource.full > resource.available - resource.reserve)
      .sort((a, b) => b.full / b.available - a.full / a.available);
  }, [data]);

  const submitRun = (event) => {
    event.preventDefault();
    const iterations = Number(params.iterations);
    const population = Number(params.population_size);
    const seed = Number(params.seed);
    if (iterations < 5 || iterations > 400) {
      notify({ tone: "error", title: "Iterations must be between 5 and 400." });
      return;
    }
    if (population < 5 || population > 80) {
      notify({ tone: "error", title: "Population must be between 5 and 80." });
      return;
    }
    onRun({ iterations, population_size: population, seed });
  };

  const saveWeights = async () => {
    setSavingWeights(true);
    try {
      await onSaveWeights(weights);
      notify({ tone: "success", title: "Objective weights saved", message: "The next SMA run will use them." });
    } catch (error) {
      notify({ tone: "error", title: "Could not save weights", message: error.message });
    } finally {
      setSavingWeights(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><SparkIcon size={14} /> Slime Mould Algorithm</div>
          <h1>Optimization studio</h1>
          <p>Configure the search and the seven-term objective, then let SMA evolve a feasible worker/task/machine/resource plan.</p>
        </div>
        <div className="heading-stats">
          <div><span>Demand</span><strong>{num(demand.units)} units</strong></div>
          <div><span>Labour demand</span><strong>{hours(demand.laborHours)}</strong></div>
          <div><span>Regular capacity</span><strong>{hours(regular)}</strong></div>
        </div>
      </div>

      <div className="grid optimize-grid">
        <Section
          title="SMA search parameters"
          subtitle="The backend runs the full metaheuristic and returns the decoded schedule."
          className="run-panel"
        >
          <form className="run-form" onSubmit={submitRun}>
            <div className="param-grid">
              <Field label="Iterations" hint="SMA evolution steps (5–400).">
                <input type="number" min="5" max="400" step="1" value={params.iterations} onChange={(e) => setParams((state) => ({ ...state, iterations: e.target.value }))} />
              </Field>
              <Field label="Population size" hint="Slime moulds per generation (5–80).">
                <input type="number" min="5" max="80" step="1" value={params.population_size} onChange={(e) => setParams((state) => ({ ...state, population_size: e.target.value }))} />
              </Field>
              <Field label="Random seed" hint="Deterministic reproduction of the run." className="span-2">
                <input type="number" min="0" step="1" value={params.seed} onChange={(e) => setParams((state) => ({ ...state, seed: e.target.value }))} />
              </Field>
            </div>

            <div className="run-estimate">
              <div><span>Evaluations</span><strong>{num(evaluations)}</strong></div>
              <div><span>Search dimensions</span><strong>{2 * data.orders.length + data.workers.length * data.tasks.length + 2}</strong></div>
              <div><span>Algorithm</span><strong>SMA</strong></div>
            </div>

            <button className="button primary run-button" type="submit" disabled={busy || data.orders.length === 0}>
              {busy ? <Spinner size={18} /> : <PlayIcon size={18} />}
              {busy ? `Optimizing… ${elapsed.toFixed(1)}s` : "Run optimization"}
            </button>
            {data.orders.length === 0 ? <p className="form-error">Add at least one order before running.</p> : null}
            {busy ? (
              <div className="run-progress">
                <div className="run-progress-bar"><span /></div>
                <p>SMA is evolving the population, decoding schedules and evaluating all seven objective terms. The first run usually takes 2–4 seconds.</p>
              </div>
            ) : null}
          </form>

          {results ? (
            <div className="last-run-card">
              <div className="last-run-head">
                <div>
                  <Badge tone={stale ? "amber" : "emerald"} dot>{stale ? "Stale result" : "Latest result"}</Badge>
                  <h3>{money(results.objective.total)} objective</h3>
                </div>
                <button className="button secondary small" onClick={() => onNavigate("results")}>
                  Open results <ArrowRightIcon size={14} />
                </button>
              </div>
              <div className="last-run-grid">
                <KeyValue label="Produced" value={`${num(results.totals.produced_units)} / ${num(results.totals.requested_units)}`} />
                <KeyValue label="Fulfilment" value={pct(results.totals.fulfillment_pct)} />
                <KeyValue label="Runtime" value={`${results.optimization.runtime_seconds}s`} />
                <KeyValue label="Improvement" value={pct(results.optimization.improvement_pct)} />
              </div>
            </div>
          ) : null}
        </Section>

        <Section
          title="Scenario snapshot"
          subtitle="What the optimizer is working with before the run."
          actions={<Badge tone={demand.laborHours > regular ? "amber" : "emerald"}>{demand.laborHours > regular ? "Tight labour" : "Labour covered"}</Badge>}
        >
          <div className="scenario-metrics">
            <div className="scenario-metric">
              <ClockIcon size={18} />
              <div><span>Labour load</span><strong>{pct((demand.laborHours / Math.max(regular, 1)) * 100)}</strong></div>
              <ProgressBar value={demand.laborHours} max={Math.max(regular, demand.laborHours)} tone={demand.laborHours > regular ? "amber" : "emerald"} height={6} />
            </div>
            <div className="scenario-metric">
              <MachineIcon size={18} />
              <div><span>Machine bottleneck</span><strong>{bottleneck ? operationLabel(bottleneck.operation) : "—"}</strong></div>
              <ProgressBar value={bottleneck?.required || 0} max={Math.max(bottleneck?.capacity || 1, bottleneck?.required || 1)} tone={bottleneck?.load > 1 ? "rose" : "blue"} height={6} />
              <small>{bottleneck ? `${num(bottleneck.required, 1)} h demand / ${num(bottleneck.capacity, 0)} h capacity` : "No operations"}</small>
            </div>
            <div className="scenario-metric">
              <ShieldIcon size={18} />
              <div><span>Reserve exposure</span><strong>{resourceDemand.length} resources</strong></div>
              <small>{resourceDemand.length ? resourceDemand.slice(0, 3).map((r) => r.name).join(", ") : "No reserve pressure at full demand"}</small>
            </div>
          </div>

          <div className="divider" />
          <h3 className="subhead">What the decoder must decide</h3>
          <ul className="check-list">
            <li><CheckIcon size={15} /> Production quantities y<sub>o</sub> within order limits.</li>
            <li><CheckIcon size={15} /> Binary worker/task/time slot assignments x<sub>w,t,k</sub>.</li>
            <li><CheckIcon size={15} /> Machine slots z<sub>t,m</sub> on eligible assets.</li>
            <li><CheckIcon size={15} /> Overtime s<sub>w</sub>, load spread and fill-rate spread.</li>
            <li><CheckIcon size={15} /> Resource consumption and security-reserve use v<sub>r</sub>.</li>
          </ul>

          <div className="callout subtle">
            <span className="callout-icon"><ScaleIcon size={19} /></span>
            <div>
              <strong>Equity is encoded in the search</strong>
              <p>Two extra genes control how the decoder shares scarce capacity. The objective then scores the resulting load and order-fill spreads.</p>
            </div>
          </div>
        </Section>
      </div>

      <Section
        title="Objective weights"
        subtitle="Every term is part of fitness. Equity and security terms are dimensionless, so these weights convert them into cost units."
        actions={<Badge tone="violet">7 terms</Badge>}
      >
        <div className="objective-formula">
          <code>Z = labor + α·gap + β·overtime − μ·units + η_L·(u_max−u_min) + η_P·(f_max−f_min) + γ·Σ(v_r/S_r)</code>
        </div>
        <div className="weight-grid">
          {WEIGHT_FIELDS.map((field) => (
            <Field
              key={field.key}
              label={<><span className="field-symbol">{field.symbol}</span> · {field.label}</>}
              hint={field.hint}
            >
              <input
                type="number"
                min="0"
                step={field.key === "mu" || field.key.startsWith("eta") || field.key === "gamma" ? "10" : "0.1"}
                value={weights[field.key]}
                onChange={(e) => setWeights((state) => ({ ...state, [field.key]: e.target.value }))}
              />
            </Field>
          ))}
        </div>
        <div className="weights-footer">
          <div className="weights-note">
            <AlertIcon size={16} />
            <span>Changing μ, η<sub>L</sub>, η<sub>P</sub> or γ can deliberately trade production volume against fairness and reserve protection. Resource ρ<sub>r</sub> values are edited in Configuration → Resources.</span>
          </div>
          <button className="button secondary" onClick={saveWeights} disabled={savingWeights}>
            {savingWeights ? <Spinner size={15} /> : null}
            {savingWeights ? "Saving…" : "Save weights"}
          </button>
        </div>
      </Section>

      <Section title="How the SMA run is decoded" subtitle="Short version for the presentation.">
        <div className="algorithm-steps">
          <div className="algorithm-step">
            <span className="step-number">01</span>
            <div>
              <strong>Encode</strong>
              <p>Each slime mould is a vector of order quantity targets, order priorities, worker-task preferences and two equity pressures.</p>
            </div>
          </div>
          <div className="algorithm-step">
            <span className="step-number">02</span>
            <div>
              <strong>Decode & repair</strong>
              <p>The decoder allocates production in eight equity-aware rounds, then assigns binary worker slots and eligible machine time. Hard constraints 1–6 hold by construction.</p>
            </div>
          </div>
          <div className="algorithm-step">
            <span className="step-number">03</span>
            <div>
              <strong>Evaluate all seven terms</strong>
              <p>Labour, experience gap, overtime, production reward, load equity, production equity and security-reserve use are computed from the decoded schedule.</p>
            </div>
          </div>
          <div className="algorithm-step">
            <span className="step-number">04</span>
            <div>
              <strong>Evolve</strong>
              <p>SMA updates positions, keeps the best solution across iterations and records best and population-mean objective values for the convergence chart.</p>
            </div>
          </div>
        </div>
      </Section>
    </div>
  );
}
