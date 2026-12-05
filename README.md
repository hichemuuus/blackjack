# BLACKJACK — Clothing Production Optimizer

BLACKJACK is an end-to-end production scheduling optimizer for a clothing factory. A FastAPI backend
generates feasible worker, machine and resource schedules with a Slime Mould Algorithm (SMA),
while a React dashboard lets planners edit factory data, run the optimizer and inspect the
result.

The optimizer decides how many units of each order to produce, which half-hour slot each
worker spends on each task, how much machine time each task consumes, and how much of each
resource is drawn from stock. It enforces all six hard constraints by construction and
minimizes a seven-term objective covering cost, experience, overtime, production, load equity,
production equity and resource-security use.

> The mathematical model is documented in [`docs/model.md`](docs/model.md). The original
> workshop brief is archived at [`docs/reference/atelier-rop-brief.pdf`](docs/reference/atelier-rop-brief.pdf).

---

## Contents

- [Overview](#overview)
- [Brand identity](#brand-identity)
- [Key features](#key-features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Usage](#usage)
- [API](#api)
- [Mathematical optimization](#mathematical-optimization)
- [Reference run](#reference-run)
- [Limitations](#limitations)
- [Contributing](#contributing)
- [Contributors](#contributors)
- [License](#license)

---

## Overview

Small clothing workshops must balance customer demand against limited worker hours, machine
capacity, material stock and experience levels. Manual planning tends to overload the cheapest
workers, concentrate production on the easiest orders, and silently consume safety stock.

This project turns that planning problem into a constrained optimization model and provides a
practical dashboard around it:

- the **decoder** builds only schedules that satisfy every hard constraint;
- the **SMA** searches the continuous preference space for a low-cost, high-fulfilment plan;
- the **API and dashboard** expose the model, the result and every constraint check without
  hiding approximations.

The shipped sample factory is a demo dataset; the optimizer itself is data-driven through the
API.

## Brand identity

BLACKJACK uses a flat, sharp-edged monochrome identity built on pure black `#000000`, charcoal
`#2B2E33`, off-white `#F4F4F1`, white `#FFFFFF`, metallic silver `#A1A8B3`, and a restrained
electric-blue focus accent `#3B82F6`. The wordmark is set in Space Grotesk at 700 weight with
`0.18em` tracking.

Brand assets live in `frontend/public/`:

- `logo-symbol.svg` — standalone symbol using `currentColor`
- `logo-primary.svg` — off-white primary lockup
- `logo-dark.svg` — white-on-black lockup
- `logo-light.svg` — black-on-white lockup
- `favicon.svg` — adaptive favicon for light and dark browser themes
- `app-icon.svg` — desktop launcher icon

The reusable React lockup is
[`frontend/src/components/BrandLogo.tsx`](frontend/src/components/BrandLogo.tsx).

## Key features

### Optimization

- Pure-Python Slime Mould Algorithm with an elitist population and a feasible-by-construction
  decoder.
- Seven-term objective: labor cost, experience-gap penalty, overtime charge, production reward,
  load equity, production equity and security-reserve penalty.
- All six hard constraints validated from the decoded binary slot schedule.
- All five soft constraints priced into the objective and reported with their observed value,
  weight and cost.
- Derived quantities: `N_t`, `u_w`, `f_o`, `s_w`, `v_r`, `S_r`, utilization spread and fill-rate
  spread.
- Explicit zero-demand handling: fill rate is `null` and excluded from the production-equity
  spread; an all-zero-demand instance returns a valid empty schedule.
- Input validation for `H_w > 0`, `B_r > 0`, `0 < rho_r < 1`, known references and at least one
  eligible machine per task.
- Reproducible runs through a configurable random seed.

### Dashboard

- Capacity and demand overview with bottleneck detection, reserve watchlist and latest-run
  summary.
- Configuration workspace for orders, workers, machines, resources and objective weights.
- Optimization studio with SMA parameters, weight controls, scenario snapshot and elapsed-time
  loading state.
- Results view with objective breakdown, hard and soft constraints, convergence chart,
  per-order production and fill rates, worker utilization and overtime, daily labor load,
  worker-to-task allocation, machine utilization, reserve consumption and task coverage.
- JSON export of the complete result payload.
- Responsive layout and stale-result warnings after configuration changes.

## Tech stack

| Layer | Technology |
|---|---|
| Backend API | Python, FastAPI, Pydantic, Uvicorn |
| Optimization | Pure Python, Slime Mould Algorithm (no solver dependency) |
| Frontend | React 19, Vite 6, hand-written CSS, inline SVG charts |
| Data storage | In-memory Python store (single process) |
| Testing | Standalone Python smoke tests; Vite production build |

## Architecture

```text
┌──────────────────────────────┐        HTTP / JSON        ┌──────────────────────────────┐
│  React dashboard (Vite)      │  ──────────────────────▶  │  FastAPI service             │
│  Dashboard · Configuration   │                           │  routes + in-memory factory  │
│  Optimization · Results      │  ◀──────────────────────  │  and latest result           │
└──────────────────────────────┘                           └──────────────┬───────────────┘
                                                                            │
                                                              ┌─────────────▼─────────────┐
                                                              │  SMA optimizer            │
                                                              │  position → decoder →     │
                                                              │  feasible schedule →      │
                                                              │  objective evaluation     │
                                                              └─────────────┬─────────────┘
                                                                            │
                                                              ┌─────────────▼─────────────┐
                                                              │  Result builder           │
                                                              │  totals, constraints,     │
                                                              │  utilization, history     │
                                                              └───────────────────────────┘
```

The backend owns the factory state. Configuration changes mutate that state; an optimization
run takes a deep snapshot, runs SMA, builds a result payload and stores the latest result. The
frontend is a single-page application that calls the `/api` endpoints. In development Vite
proxies `/api` to the backend; in production FastAPI serves the built `frontend/dist` files.

## Project structure

```text
projetROP/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── data.py          # sample factory + default weights
│   │   ├── main.py          # FastAPI routes and in-memory store
│   │   ├── models.py        # Pydantic API/domain models
│   │   ├── optimizer.py     # SMA, decoder, objective, hard constraints
│   │   └── results.py       # result JSON, constraint checks and flags
│   ├── tests/
│   │   └── smoke_test.py    # standalone model smoke tests
│   └── requirements.txt
├── frontend/
│   ├── public/              # BLACKJACK brand assets
│   │   ├── app-icon.svg
│   │   ├── favicon.svg
│   │   ├── logo-dark.svg
│   │   ├── logo-light.svg
│   │   ├── logo-primary.svg
│   │   └── logo-symbol.svg
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js       # dev proxy /api → 127.0.0.1:8000
│   └── src/
│       ├── App.jsx          # shell, navigation and data loading
│       ├── api.js           # API client
│       ├── main.jsx
│       ├── styles.css
│       ├── utils.js
│       ├── components/      # charts, icons, brand lockup, shared UI
│       └── pages/           # Dashboard, Configuration, Optimization, Results
├── docs/
│   ├── model.md             # mathematical model and assumptions
│   └── reference/
│       └── atelier-rop-brief.pdf
├── .github/                 # CODEOWNERS and pull-request template
├── .gitignore
├── CONTRIBUTING.md
├── README.md
└── LICENSE
```

Generated directories such as `backend/.venv/`, `frontend/node_modules/` and
`frontend/dist/` are ignored by Git.

## Getting started

### Prerequisites

- Python 3.11 or newer (the project is tested with Python 3.14.7)
- Node.js 20 or newer and npm (tested with Node 24.21.0 and npm 12.2.0)

### 1. Backend

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --reload --port 8000
```

- API root: `http://127.0.0.1:8000`
- Interactive documentation: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/api/health`

### 2. Frontend (development)

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` requests to `http://127.0.0.1:8000`.

### 3. Single-command demo (production build)

The backend mounts `frontend/dist` only if it exists **at startup**, so build first:

```bash
cd frontend
npm run build

cd ../backend
.venv/bin/uvicorn app.main:app --port 8000
```

Then open `http://127.0.0.1:8000`.

### 4. Model smoke tests

```bash
cd backend
.venv/bin/python tests/smoke_test.py
```

The tests cover a feasible sample run, zero total demand, mixed zero-demand orders, invalid
security ratios, invalid resource capacity, invalid worker capacity, unknown clothing types and
tasks without eligible machines.

## Usage

1. **Review the dashboard.** Check demand, worker and machine capacity, bottleneck operations
   and the resource reserve watchlist.
2. **Edit the configuration.** In **Configuration** you can:
   - add or edit an order (quantity `0` is allowed and handled explicitly);
   - edit a worker's experience, daily hours or cost;
   - edit a machine's eligible operations or daily hours;
   - edit a resource's available stock or security ratio `rho_r` (`0 < rho_r < 1`).
3. **Run the optimizer.** In **Optimization**:
   - keep or change `iterations` (`60` by default), `population_size` (`24`) and `seed` (`42`);
   - optionally change `alpha`, `beta`, `mu`, `eta_L`, `eta_P` and `gamma`, then save the weights;
   - press **Run optimization**.
4. **Inspect the result.** The app navigates to **Results**, where you can review:
   - the six hard constraints and their equations;
   - the seven objective terms and the total;
   - soft-constraint values, weights and costs;
   - the convergence chart and improvement percentage;
   - per-order production and fill rates;
   - worker utilization, overtime and daily load;
   - worker-to-task assignments;
   - machine utilization and security-reserve consumption.
5. **Export.** Use **Export JSON** to download the complete result payload.
6. **Re-run after changes.** Any configuration change marks the previous result as stale; run
   the optimizer again to refresh it.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health and algorithm metadata |
| `GET` | `/api/data` | Full factory: workers, machines, resources, tasks, clothing types, orders, parameters and weights |
| `POST` | `/api/orders` | Create an order (`201`) |
| `PUT` | `/api/orders/{id}` | Update an order |
| `DELETE` | `/api/orders/{id}` | Delete an order |
| `PUT` | `/api/workers/{id}` | Update a worker |
| `PUT` | `/api/machines/{id}` | Update a machine |
| `PUT` | `/api/resources/{id}` | Update a resource, including `security_ratio` |
| `PUT` | `/api/weights` | Replace the six objective weights |
| `POST` | `/api/optimize` | Run SMA with `iterations`, `population_size` and `seed` |
| `GET` | `/api/results` | Latest result, or `404` before the first run |
| `POST` | `/api/reset` | Restore the sample factory and clear the result |

Validation failures return `422` with a readable `detail`. Running with no orders returns `400`.
Unknown ids return `404`.

Example:

```bash
curl -X POST http://127.0.0.1:8000/api/optimize \
  -H 'Content-Type: application/json' \
  -d '{"iterations":60,"population_size":24,"seed":42}'
```

## Mathematical optimization

The full formulation, symbols and assumptions are in [`docs/model.md`](docs/model.md). The
implementation follows that document.

### Decision variables

- `x[w,t,k]` — binary; worker `w` performs task `t` in half-hour slot `k`.
- `y[o]` — integer units produced for order `o` (one clothing type per order; see assumptions).
- `z[t,m]` — non-negative slot allocation of task `t` on eligible machine `m`.
- `s_w`, `u_max`, `u_min`, `f_max`, `f_min`, `v_r` — derived from the decoded schedule.

### Derived quantities

- `N_t = sum_o y[o]` for orders containing task `t`.
- `u_w = hours_worked / H_w`, with `H_w = max_hours_per_day * horizon_days`.
- `f_o = produced_o / requested_o`; `null` when requested is zero.
- `s_w = max(0, hours_worked - H_w)`.
- `v_r = max(0, used_r - (B_r - S_r))`, with `S_r = rho_r * B_r`.

### Objective (minimized)

```text
Z = labor_cost
  + alpha * sum(g_wt * x_wtk)
  + beta  * sum(s_w)
  - mu    * sum(y_o)
  + eta_L * (u_max - u_min)
  + eta_P * (f_max - f_min)
  + gamma * sum(v_r / S_r)
```

### Hard constraints

1. **One task at a time** — a worker has at most one task per slot.
2. **Workload coverage** — assigned slots cover `d_t * N_t`, rounded up to whole slots.
3. **Machine eligibility** — every machine allocation uses a machine whose operations include
   the task.
4. **Machine time limit** — aggregated machine slots do not exceed `L_m`.
5. **Resource cap** — resource consumption never exceeds `B_r`.
6. **Order limits** — `0 <= y[o] <= requested[o]`.

The decoder allocates orders in eight equity-aware rounds, checks resources and machines before
committing, and binary-searches the largest feasible unit count when a full batch does not fit.
No schedule that violates constraints 1–6 is evaluated by the objective.

### Soft constraints

| # | Constraint | Weight |
|---|---|---|
| 7 | Overtime | `beta` |
| 8 | Experience gap | `alpha` |
| 9 | Load equity `u_max - u_min` | `eta_L` |
| 10 | Production equity `f_max - f_min` | `eta_P` |
| 11 | Security-reserve use `v_r / S_r` | `gamma` |

All seven terms are recomputed from the decoded schedule for every candidate, so every weight
affects the search.

### SMA encoding

Each position is a vector in `[0,1]^D`:

```text
[q_1..q_O | p_1..p_O | pref_11..pref_WT | phi_L | phi_P]
```

- `q_o` — target production fraction for order `o`.
- `p_o` — base priority for order `o`.
- `pref_wt` — worker preference for task `t`.
- `phi_L` — decoder load-equity pressure.
- `phi_P` — decoder production-equity pressure.

Two heuristic seeds (quantity target `0.85`, different fairness pressures) plus random
positions form the initial population. The SMA update is elitist, keeps the best position and
uses reflected boundary handling for `[0,1]`. `history` records the best and population mean
after every iteration; the best curve is monotone by construction.

### Key assumptions

1. **One clothing type per order.** The model permits `y[o,c]`; the sample and UI create one
   clothing type per order, so `y[o,c]` reduces to `y[o]`.
2. **Regular capacity horizon.** `H_w = max_hours_per_day * horizon_days`. The sample uses
   10 days × 8 h/day = 80 h maximum calendar, with worker-specific `H_w` between 50 and 70 h.
   The half-hour calendar itself allows at most 8 h on any day.
3. **Whole-slot rounding.** Required duration is rounded up per order-task, so coverage can
   exceed `d_t * N_t` by less than one slot. The constraint is `>=`, so this remains feasible.
4. **Machine allocation is aggregated and greedy.** `z[t,m]` is not time-indexed; the decoder
   fills eligible machines with the most remaining capacity first.
5. **Due dates are informational.** The model has no due-date or precedence constraint;
   `due_day` is displayed but not optimized.
6. **Resource consumption is quantity-based.** `a_tr * N_t` is charged once per task/order.
7. **Security stock is soft above `B_r - S_r`** and hard at `B_r`. Reserve use is allowed and
   penalized; the hard cap is never exceeded.
8. **Zero-demand orders** produce nothing, have `fill_rate = null`, and are excluded from
   `f_min/f_max`.
9. **Weight calibration is a presentation choice.** The defaults (`alpha=1`, `beta=18`,
   `mu=50`, `eta_L=4000`, `eta_P=5000`, `gamma=600`) were chosen for a balanced demo plan; the
   model does not prescribe numeric values.
10. **SMA is a stochastic metaheuristic.** A run is reproducible with its seed but does not
    guarantee the global optimum, and some seeds may find little or no improvement.
11. **The store is in-memory and single-process.** Restarting the API resets configuration and
    the latest result. Multiple Uvicorn workers would need a shared store.
12. **Static frontend mount is decided at import time.** Build `frontend/dist` before starting
    Uvicorn for the single-command deployment.

## Reference run

With the shipped sample data and defaults (`60` iterations, population `24`, seed `42`):

| Metric | Value |
|---|---|
| Produced | 953 / 1200 units |
| Overall fill | 79.42% |
| Objective `Z` | -28,456.19 |
| SMA improvement | 5.67% over the initial best |
| Overtime | 111.5 h |
| Load spread `u_max - u_min` | 0.1071 |
| Fill spread `f_max - f_min` | 0.1450 |
| Resources in reserve | 5 |
| Hard constraints | all 6 satisfied |
| Runtime | ~2.8 s |

Results are seed-dependent; the UI exposes the seed so runs are reproducible.

## Limitations

- No database, authentication or multi-user persistence.
- No due-date, precedence, release-date, setup-time or shift-calendar constraints (not in the
  model).
- Bulk/multi-clothing orders are not supported; one clothing type per order.
- Machine scheduling is aggregated rather than time-indexed, so there is no machine Gantt view.
- Tasks, clothing types and horizon parameters are sample/static; only orders, workers,
  machines, resources and weights are editable in the UI.
- Pure SMA without a local-search hybrid; convergence quality varies by seed.
- No automated browser/UI tests; the frontend is verified by build and API integration.
- Export is JSON only.
- Optimizer cost grows with population × iterations × orders × tasks × workers; very large
  instances would need incremental evaluation or caching.

## Contributing

Issues and pull requests are welcome; see [`CONTRIBUTING.md`](CONTRIBUTING.md) for the
development workflow. Before opening a pull request:

1. Run the model smoke tests: `cd backend && .venv/bin/python tests/smoke_test.py`.
2. Build the frontend: `cd frontend && npm run build`.
3. Keep the optimizer's mathematical model and hard-constraint guarantees intact.
4. Do not commit virtual environments, `node_modules`, build output or local `.env` files.

## Contributors

The project is developed by the contributors listed in [`LICENSE`](LICENSE):

- BOUHADJEB Hichem [hichemuuus](https://github.com/hichemuuus)
- REFFES Khadidja ([@fuanaaa](https://github.com/fuanaaa))
- ZOHRET BOUHALOUANE Abdelrahmen([@Azln0](https://github.com/Azln0))
- HAMOU Ines [critiveneines-ux](https://github.com/critiveneines-ux)
- BOUAKILI Nesrine ([@DevNessrine-3134](https://github.com/DevNessrine-3134))
- BENDAHA Ahmed ([@goldahmed15](https://github.com/goldahmed15))
- KADRAOUI Mohamed el Kacem[Kacemkd7](https://github.com/Kacemkd7)
- MECHERNANE Rayaine karim ([@MECHRANE-Rayaine-Karim](https://github.com/MECHERNANE-Rayaine-Karim))
- BERRACHED Serine [rine251](https://github.com/rine251)

## License

See [`LICENSE`](LICENSE) for the license and copyright attribution.
