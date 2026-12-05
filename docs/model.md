# Clothing Production Scheduling: Mathematical Model

Metaheuristic project (Python): scheduling workers, machines and resources to produce clothing orders, with equity and security requirements, solved with the Slime Mold Algorithm (SMA).

## 1. Sets

| Symbol | Meaning |
|---|---|
| $W$ | workers |
| $T$ | tasks |
| $M$ | machines |
| $R$ | resources |
| $O$ | orders |
| $C$ | clothings |
| $F$ | clothing families |
| $K = \{1,\dots,K\}$ | time slots, each of $\ell$ hours |

Derived relations:

- $\varphi(c) \in F$ is the family of clothing $c$.
- $T_f \subseteq T$ is the set of tasks required by family $f$.
- $M_t \subseteq M$ is the set of machines on which task $t$ can run.

## 2. Parameters

| Symbol | Meaning |
|---|---|
| $q_{oc}$ | quantity of clothing $c$ requested in order $o$ |
| $e_w \in [0,10]$ | experience level of worker $w$ |
| $H_w$ | hour capacity of worker $w$ |
| $\delta_t \in [0,10]$ | difficulty of task $t$ |
| $d_t$ | duration of task $t$ in slots, per unit of clothing |
| $L_m$ | usage time limit of machine $m$, in slots |
| $B_r$ | available amount of resource $r$ |
| $a_{tr}$ | amount of resource $r$ consumed by task $t$ per unit |
| $c_{wt}$ | cost of worker $w$ on task $t$ per slot |
| $g_{wt} = \max(0,\ \delta_t - e_w)$ | experience gap, precomputed |
| $\rho_r \in (0,1)$ | security ratio of resource $r$ |
| $S_r = \rho_r B_r$ | security stock of resource $r$ (reserve to keep untouched) |
| $\alpha, \beta, \mu$ | weights: experience penalty, overtime charge, production reward |
| $\eta_L, \eta_P, \gamma$ | weights: load equity, production equity, security |

## 3. Decision variables

| Variable | Domain | Meaning |
|---|---|---|
| $x_{wtk}$ | $\{0,1\}$ | 1 if worker $w$ works on task $t$ in slot $k$ |
| $y_{oc}$ | $\mathbb{N}$ | units of clothing $c$ produced for order $o$ |
| $z_{tm}$ | $\ge 0$ | slots of task $t$ run on machine $m$ |
| $s_w$ | $\ge 0$ | overtime hours of worker $w$ |
| $u^{\max}, u^{\min}$ | $\ge 0$ | highest and lowest worker utilization |
| $f^{\max}, f^{\min}$ | $\ge 0$ | highest and lowest order fill rate |
| $v_r$ | $\ge 0$ | amount of security stock of resource $r$ consumed |

Derived quantities:

$$N_t = \sum_{o \in O}\ \sum_{c \,:\, t \in T_{\varphi(c)}} y_{oc} \qquad \text{(units passing through task } t\text{)}$$

$$u_w = \frac{\ell \sum_{t,k} x_{wtk}}{H_w} \qquad \text{(utilization of worker } w\text{)}$$

$$f_o = \frac{\sum_{c} y_{oc}}{\sum_{c} q_{oc}} \qquad \text{(fill rate of order } o\text{)}$$

## 4. Objective

$$
\begin{aligned}
\min Z =\ & \underbrace{\sum_{w,t,k} c_{wt}\, x_{wtk}}_{\text{labor cost}}
+ \underbrace{\alpha \sum_{w,t,k} g_{wt}\, x_{wtk}}_{\text{experience penalty}}
+ \underbrace{\beta \sum_{w} s_w}_{\text{overtime charge}}
- \underbrace{\mu \sum_{o,c} y_{oc}}_{\text{production reward}} \\
& + \underbrace{\eta_L\,(u^{\max} - u^{\min})}_{\text{load equity}}
+ \underbrace{\eta_P\,(f^{\max} - f^{\min})}_{\text{production equity}}
+ \underbrace{\gamma \sum_{r} \frac{v_r}{S_r}}_{\text{security}}
\end{aligned}
$$

The equity and security terms are dimensionless, so $\eta_L$, $\eta_P$ and $\gamma$ convert them into cost units. Their scale should be chosen relative to a typical labor cost.

## 5. Constraints

**Hard constraints**

1. One task at a time: $\sum_{t} x_{wtk} \le 1 \quad \forall w, k$
2. Workload coverage: $\sum_{w,k} x_{wtk} \ge d_t\, N_t \quad \forall t$
3. Machine eligibility: $\sum_{m \in M_t} z_{tm} = \sum_{w,k} x_{wtk} \quad \forall t$
4. Machine time limit: $\sum_{t \,:\, m \in M_t} z_{tm} \le L_m \quad \forall m$
5. Resource cap: $\sum_{t} a_{tr}\, N_t \le B_r \quad \forall r$
6. Order limits: $0 \le y_{oc} \le q_{oc} \quad \forall o, c$

**Soft constraints (translated into the objective)**

7. Overtime: $s_w \ge \ell \sum_{t,k} x_{wtk} - H_w, \quad s_w \ge 0 \quad \forall w$, charged through $\beta$.
8. Experience gap: assigning worker $w$ to a task harder than their level is allowed, charged through $\alpha\, g_{wt}$.
9. Load equity: $u^{\max} \ge u_w$ and $u^{\min} \le u_w \quad \forall w$. Minimizing $u^{\max} - u^{\min}$ spreads the work fairly relative to each worker's capacity, so the cheapest workers are not overloaded while others idle.
10. Production equity: $f^{\max} \ge f_o$ and $f^{\min} \le f_o \quad \forall o$. Minimizing $f^{\max} - f^{\min}$ gives every order a similar fill rate, so production is not concentrated on the easiest or cheapest orders.
11. Security stock: $v_r \ge \sum_{t} a_{tr}\, N_t - (B_r - S_r), \quad v_r \ge 0 \quad \forall r$, charged through $\gamma\, v_r / S_r$. Resources may be consumed up to the hard cap $B_r$, but dipping into the reserve $S_r$ is penalized in proportion to the fraction of the reserve used.

## 6. Modeling assumptions

- $k$ is a time slot (time-indexed formulation), not a duration.
- $a_{tr}$ is the consumption per unit of clothing processed, not per slot.
- Machine limits are aggregated over the whole horizon.
- No precedence or due-date constraints, since none were specified.
- Load equity is measured on utilization $u_w = \text{hours worked} / H_w$, so workers with different capacities are compared fairly. The max-min spread can be replaced by the variance or the Gini index of $u_w$ without changing the rest.
- Production equity is measured across orders through the fill rate $f_o$.
- "Security" is modeled as a security stock (reserve) of each resource, which is the usual operations meaning. The hard cap $B_r$ stays, and the reserve is a soft layer on top of it.
- $\mu$ should be large enough that producing a unit beats saving its wages, or production can be optimized first and cost second.

## 7. Mapping to the Slime Mold Algorithm

SMA works on continuous vectors, so each slime mold position encodes worker priorities per task. A decoder turns a position into a schedule $x$, then computes $y$, $z$, $s$, $u_w$, $f_o$ and $v_r$ from it. The decoder only builds schedules that satisfy the hard constraints 1 to 6, so SMA optimizes only the soft terms of $Z$: cost, experience, overtime, production, load equity, production equity and security.

Next step: design the encoding and the decoder.
