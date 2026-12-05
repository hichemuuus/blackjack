import React, { useMemo, useState } from "react";
import {
  Badge,
  Field,
  Modal,
  ProgressBar,
  Section,
  Tabs,
} from "../components/ui.jsx";
import {
  BoxIcon,
  EditIcon,
  MachineIcon,
  OrdersIcon,
  PlusIcon,
  ShieldIcon,
  TrashIcon,
  WorkersIcon,
} from "../components/Icons.jsx";
import { api } from "../api.js";
import {
  clothingName,
  hours,
  money,
  num,
  operationLabel,
  OPERATIONS,
  pct,
  securityStock,
  sum,
} from "../utils.js";

const EMPTY_ORDER = {
  customer: "",
  clothing_type_id: "",
  quantity: 100,
  due_day: 10,
  status: "open",
};

export default function Configuration({ data, refresh, notify }) {
  const [tab, setTab] = useState("orders");
  const [orderDialog, setOrderDialog] = useState(null);
  const [workerDialog, setWorkerDialog] = useState(null);
  const [machineDialog, setMachineDialog] = useState(null);
  const [resourceDialog, setResourceDialog] = useState(null);
  const [saving, setSaving] = useState(false);
  const days = data.parameters.horizon_days;

  const orderCounts = useMemo(
    () => ({
      orders: data.orders.length,
      workers: data.workers.length,
      machines: data.machines.length,
      resources: data.resources.length,
    }),
    [data],
  );

  const run = async (action, success) => {
    setSaving(true);
    try {
      await action();
      await refresh();
      notify({ tone: "success", title: success });
      return true;
    } catch (error) {
      notify({ tone: "error", title: "Could not save changes", message: error.message });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveOrder = async (event) => {
    event.preventDefault();
    const form = orderDialog.form;
    const payload = {
      customer: form.customer.trim(),
      clothing_type_id: form.clothing_type_id,
      quantity: Number(form.quantity),
      due_day: Number(form.due_day),
      status: form.status || "open",
    };
    if (!payload.customer || !payload.clothing_type_id || payload.quantity < 0) {
      notify({ tone: "error", title: "Check the order fields", message: "Customer, clothing type and a non-negative quantity are required." });
      return;
    }
    const ok = await run(
      () =>
        orderDialog.mode === "create"
          ? api.createOrder(payload)
          : api.updateOrder(orderDialog.item.id, payload),
      orderDialog.mode === "create" ? "Order created" : "Order updated",
    );
    if (ok) setOrderDialog(null);
  };

  const saveWorker = async (event) => {
    event.preventDefault();
    const form = workerDialog.form;
    const ok = await run(
      () =>
        api.updateWorker(workerDialog.item.id, {
          name: form.name.trim(),
          role: form.role.trim(),
          experience: Number(form.experience),
          max_hours_per_day: Number(form.max_hours_per_day),
          hourly_cost: Number(form.hourly_cost),
        }),
      "Worker updated",
    );
    if (ok) setWorkerDialog(null);
  };

  const saveMachine = async (event) => {
    event.preventDefault();
    const form = machineDialog.form;
    if (!form.operations.length) {
      notify({ tone: "error", title: "Select at least one operation" });
      return;
    }
    const ok = await run(
      () =>
        api.updateMachine(machineDialog.item.id, {
          name: form.name.trim(),
          kind: form.kind.trim(),
          operations: form.operations,
          hours_per_day: Number(form.hours_per_day),
        }),
      "Machine updated",
    );
    if (ok) setMachineDialog(null);
  };

  const saveResource = async (event) => {
    event.preventDefault();
    const form = resourceDialog.form;
    const ratio = Number(form.security_ratio);
    if (ratio <= 0 || ratio >= 1) {
      notify({ tone: "error", title: "Security ratio out of range", message: "rho_r must satisfy 0 < rho_r < 1." });
      return;
    }
    const ok = await run(
      () =>
        api.updateResource(resourceDialog.item.id, {
          name: form.name.trim(),
          unit: form.unit.trim(),
          available: Number(form.available),
          security_ratio: ratio,
        }),
      "Resource updated",
    );
    if (ok) setResourceDialog(null);
  };

  const deleteOrder = async (order) => {
    if (!window.confirm(`Delete ${order.reference} for ${order.customer}?`)) return;
    await run(() => api.deleteOrder(order.id), "Order deleted");
  };

  const openOrder = (order = null) => {
    if (!order) {
      setOrderDialog({
        mode: "create",
        form: {
          ...EMPTY_ORDER,
          clothing_type_id: data.clothing_types[0]?.id || "",
          due_day: Math.min(10, days),
        },
      });
    } else {
      setOrderDialog({ mode: "edit", item: order, form: { ...order } });
    }
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><EditIcon size={14} /> Factory master data</div>
          <h1>Configuration</h1>
          <p>Edit orders, workers, machines, material limits and resource security ratios. All changes affect the next optimization run.</p>
        </div>
        <div className="heading-stats">
          <div><span>Horizon</span><strong>{days} days</strong></div>
          <div><span>Slot</span><strong>{data.parameters.slot_hours} h</strong></div>
          <div><span>Regular labour</span><strong>{hours(sum(data.workers, (w) => w.max_hours_per_day * days))}</strong></div>
        </div>
      </div>

      <div className="panel">
        <Tabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "orders", label: "Orders", count: orderCounts.orders },
            { id: "workers", label: "Workers", count: orderCounts.workers },
            { id: "machines", label: "Machines", count: orderCounts.machines },
            { id: "resources", label: "Resources", count: orderCounts.resources },
          ]}
        />

        {tab === "orders" ? (
          <div className="tab-panel">
            <div className="tab-toolbar">
              <div>
                <h2>Production orders</h2>
                <p>Quantity 0 is allowed; zero-demand orders are excluded from production-equity spreads.</p>
              </div>
              <button className="button primary small" onClick={() => openOrder()}>
                <PlusIcon size={15} /> Add order
              </button>
            </div>
            <div className="table-wrap" tabIndex={0}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Customer</th>
                    <th>Clothing</th>
                    <th className="num">Quantity</th>
                    <th className="num">Due day</th>
                    <th>Status</th>
                    <th className="actions-col">Actions</th>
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
                      <td><Badge tone={order.status === "scheduled" ? "emerald" : order.quantity === 0 ? "slate" : "amber"}>{order.quantity === 0 ? "zero demand" : order.status}</Badge></td>
                      <td>
                        <div className="row-actions">
                          <button className="icon-button" title="Edit order" onClick={() => openOrder(order)}><EditIcon size={16} /></button>
                          <button className="icon-button danger" title="Delete order" onClick={() => deleteOrder(order)}><TrashIcon size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {data.orders.length === 0 ? (
                    <tr><td colSpan="7" className="table-empty">No orders. Add one to enable optimization.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {tab === "workers" ? (
          <div className="tab-panel">
            <div className="tab-toolbar">
              <div>
                <h2>Workers</h2>
                <p>H<sub>w</sub> = max hours per day × horizon. Utilisation uses H<sub>w</sub> as denominator.</p>
              </div>
              <Badge tone="blue" dot>{data.workers.length} people</Badge>
            </div>
            <div className="table-wrap" tabIndex={0}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Worker</th>
                    <th>Role</th>
                    <th>Experience</th>
                    <th className="num">Hours/day</th>
                    <th className="num">H<sub>w</sub> horizon</th>
                    <th className="num">Cost/hour</th>
                    <th className="actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.workers.map((worker) => (
                    <tr key={worker.id}>
                      <td>
                        <div className="person-cell">
                          <span className="avatar">{worker.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span>
                          <div><strong>{worker.name}</strong><small className="mono">{worker.id}</small></div>
                        </div>
                      </td>
                      <td>{worker.role}</td>
                      <td>
                        <div className="experience-cell">
                          <Badge tone={worker.experience >= 4 ? "emerald" : worker.experience >= 3 ? "blue" : "slate"}>
                            Lv {worker.experience}
                          </Badge>
                          <ProgressBar value={worker.experience} max={10} tone="blue" height={5} />
                        </div>
                      </td>
                      <td className="num">{num(worker.max_hours_per_day, 1)} h</td>
                      <td className="num">{num(worker.max_hours_per_day * days, 1)} h</td>
                      <td className="num">{money(worker.hourly_cost, 2)}</td>
                      <td>
                        <div className="row-actions">
                          <button className="icon-button" title="Edit worker" onClick={() => setWorkerDialog({ item: worker, form: { ...worker } })}><EditIcon size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {tab === "machines" ? (
          <div className="tab-panel">
            <div className="tab-toolbar">
              <div>
                <h2>Machines</h2>
                <p>L<sub>m</sub> is aggregated over the horizon. A machine can only receive tasks whose operation it supports.</p>
              </div>
              <Badge tone="violet" dot>{data.machines.length} assets</Badge>
            </div>
            <div className="table-wrap" tabIndex={0}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Machine</th>
                    <th>Kind</th>
                    <th>Eligible operations</th>
                    <th className="num">Hours/day</th>
                    <th className="num">L<sub>m</sub> horizon</th>
                    <th className="actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.machines.map((machine) => (
                    <tr key={machine.id}>
                      <td>
                        <div className="person-cell">
                          <span className="machine-icon"><MachineIcon size={16} /></span>
                          <div><strong>{machine.name}</strong><small className="mono">{machine.id}</small></div>
                        </div>
                      </td>
                      <td>{machine.kind}</td>
                      <td>
                        <div className="tag-row">
                          {machine.operations.map((operation) => <Badge key={operation} tone="slate">{operationLabel(operation)}</Badge>)}
                        </div>
                      </td>
                      <td className="num">{num(machine.hours_per_day, 1)} h</td>
                      <td className="num">{num(machine.hours_per_day * days, 1)} h</td>
                      <td>
                        <div className="row-actions">
                          <button className="icon-button" title="Edit machine" onClick={() => setMachineDialog({ item: machine, form: { ...machine, operations: [...machine.operations] } })}><EditIcon size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {tab === "resources" ? (
          <div className="tab-panel">
            <div className="tab-toolbar">
              <div>
                <h2>Resources & security stock</h2>
                <p>S<sub>r</sub> = ρ<sub>r</sub> × B<sub>r</sub>. Consumption above B<sub>r</sub> − S<sub>r</sub> enters the reserve and is charged by γ v<sub>r</sub>/S<sub>r</sub>.</p>
              </div>
              <Badge tone="emerald" dot>{data.resources.length} materials</Badge>
            </div>
            <div className="table-wrap" tabIndex={0}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Resource</th>
                    <th className="num">Available B<sub>r</sub></th>
                    <th className="num">Security ratio ρ<sub>r</sub></th>
                    <th className="num">Security stock S<sub>r</sub></th>
                    <th className="num">Usable before reserve</th>
                    <th className="actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.resources.map((resource) => {
                    const stock = securityStock(resource);
                    return (
                      <tr key={resource.id}>
                        <td>
                          <div className="person-cell">
                            <span className="resource-icon"><BoxIcon size={16} /></span>
                            <div><strong>{resource.name}</strong><small className="mono">{resource.id}</small></div>
                          </div>
                        </td>
                        <td className="num">{num(resource.available, 1)} {resource.unit}</td>
                        <td className="num">{pct(resource.security_ratio * 100, 0)}</td>
                        <td className="num">
                          <span className="inline-icon"><ShieldIcon size={13} /> {num(stock, 1)} {resource.unit}</span>
                        </td>
                        <td className="num">{num(resource.available - stock, 1)} {resource.unit}</td>
                        <td>
                          <div className="row-actions">
                            <button className="icon-button" title="Edit resource" onClick={() => setResourceDialog({ item: resource, form: { ...resource } })}><EditIcon size={16} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>

      <Modal
        open={Boolean(orderDialog)}
        title={orderDialog?.mode === "create" ? "Add production order" : "Edit production order"}
        subtitle="Orders drive N_t, fill rates and production equity."
        onClose={() => setOrderDialog(null)}
        footer={
          <>
            <button className="button ghost" onClick={() => setOrderDialog(null)}>Cancel</button>
            <button className="button primary" onClick={saveOrder} disabled={saving}>{saving ? "Saving…" : "Save order"}</button>
          </>
        }
      >
        {orderDialog ? (
          <form className="form-grid" onSubmit={saveOrder}>
            <Field label="Customer">
              <input value={orderDialog.form.customer} onChange={(e) => setOrderDialog((state) => ({ ...state, form: { ...state.form, customer: e.target.value } }))} placeholder="Customer name" required />
            </Field>
            <Field label="Clothing type">
              <select value={orderDialog.form.clothing_type_id} onChange={(e) => setOrderDialog((state) => ({ ...state, form: { ...state.form, clothing_type_id: e.target.value } }))}>
                {data.clothing_types.map((clothing) => <option key={clothing.id} value={clothing.id}>{clothing.name}</option>)}
              </select>
            </Field>
            <Field label="Quantity" hint="0 is allowed; the order then has no fill-rate effect.">
              <input type="number" min="0" step="1" value={orderDialog.form.quantity} onChange={(e) => setOrderDialog((state) => ({ ...state, form: { ...state.form, quantity: e.target.value } }))} required />
            </Field>
            <Field label="Due day" hint="Informational only; the revised model has no due-date constraint.">
              <input type="number" min="1" max="365" step="1" value={orderDialog.form.due_day} onChange={(e) => setOrderDialog((state) => ({ ...state, form: { ...state.form, due_day: e.target.value } }))} required />
            </Field>
            {orderDialog.mode === "edit" ? (
              <Field label="Status" className="span-2">
                <select value={orderDialog.form.status} onChange={(e) => setOrderDialog((state) => ({ ...state, form: { ...state.form, status: e.target.value } }))}>
                  <option value="open">Open</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="delivered">Delivered</option>
                </select>
              </Field>
            ) : null}
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(workerDialog)}
        title="Edit worker"
        subtitle="H_w = max hours per day × horizon days."
        onClose={() => setWorkerDialog(null)}
        footer={
          <>
            <button className="button ghost" onClick={() => setWorkerDialog(null)}>Cancel</button>
            <button className="button primary" onClick={saveWorker} disabled={saving}>{saving ? "Saving…" : "Save worker"}</button>
          </>
        }
      >
        {workerDialog ? (
          <form className="form-grid" onSubmit={saveWorker}>
            <Field label="Name"><input value={workerDialog.form.name} onChange={(e) => setWorkerDialog((state) => ({ ...state, form: { ...state.form, name: e.target.value } }))} required /></Field>
            <Field label="Role"><input value={workerDialog.form.role} onChange={(e) => setWorkerDialog((state) => ({ ...state, form: { ...state.form, role: e.target.value } }))} required /></Field>
            <Field label="Experience (0–10)"><input type="number" min="0" max="10" step="1" value={workerDialog.form.experience} onChange={(e) => setWorkerDialog((state) => ({ ...state, form: { ...state.form, experience: e.target.value } }))} required /></Field>
            <Field label="Max hours per day" hint={`H_w = ${num(Number(workerDialog.form.max_hours_per_day || 0) * days, 1)} h over the horizon`}><input type="number" min="0.5" max="12" step="0.5" value={workerDialog.form.max_hours_per_day} onChange={(e) => setWorkerDialog((state) => ({ ...state, form: { ...state.form, max_hours_per_day: e.target.value } }))} required /></Field>
            <Field label="Hourly cost (€)" className="span-2"><input type="number" min="0.01" step="0.5" value={workerDialog.form.hourly_cost} onChange={(e) => setWorkerDialog((state) => ({ ...state, form: { ...state.form, hourly_cost: e.target.value } }))} required /></Field>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(machineDialog)}
        title="Edit machine"
        subtitle="An operation must be supported for a task to be allocated to this machine."
        onClose={() => setMachineDialog(null)}
        footer={
          <>
            <button className="button ghost" onClick={() => setMachineDialog(null)}>Cancel</button>
            <button className="button primary" onClick={saveMachine} disabled={saving}>{saving ? "Saving…" : "Save machine"}</button>
          </>
        }
      >
        {machineDialog ? (
          <form className="form-grid" onSubmit={saveMachine}>
            <Field label="Name"><input value={machineDialog.form.name} onChange={(e) => setMachineDialog((state) => ({ ...state, form: { ...state.form, name: e.target.value } }))} required /></Field>
            <Field label="Kind"><input value={machineDialog.form.kind} onChange={(e) => setMachineDialog((state) => ({ ...state, form: { ...state.form, kind: e.target.value } }))} required /></Field>
            <Field label="Hours per day"><input type="number" min="0.5" max="24" step="0.5" value={machineDialog.form.hours_per_day} onChange={(e) => setMachineDialog((state) => ({ ...state, form: { ...state.form, hours_per_day: e.target.value } }))} required /></Field>
            <div className="field">
              <span className="field-label">Eligible operations</span>
              <div className="checkbox-grid">
                {OPERATIONS.map((operation) => (
                  <label key={operation} className="checkbox-pill">
                    <input
                      type="checkbox"
                      checked={machineDialog.form.operations.includes(operation)}
                      onChange={(e) => setMachineDialog((state) => {
                        const next = e.target.checked
                          ? [...state.form.operations, operation]
                          : state.form.operations.filter((item) => item !== operation);
                        return { ...state, form: { ...state.form, operations: next } };
                      })}
                    />
                    {operationLabel(operation)}
                  </label>
                ))}
              </div>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(resourceDialog)}
        title="Edit resource"
        subtitle="B_r must be positive and 0 < ρ_r < 1."
        onClose={() => setResourceDialog(null)}
        footer={
          <>
            <button className="button ghost" onClick={() => setResourceDialog(null)}>Cancel</button>
            <button className="button primary" onClick={saveResource} disabled={saving}>{saving ? "Saving…" : "Save resource"}</button>
          </>
        }
      >
        {resourceDialog ? (
          <form className="form-grid" onSubmit={saveResource}>
            <Field label="Name"><input value={resourceDialog.form.name} onChange={(e) => setResourceDialog((state) => ({ ...state, form: { ...state.form, name: e.target.value } }))} required /></Field>
            <Field label="Unit"><input value={resourceDialog.form.unit} onChange={(e) => setResourceDialog((state) => ({ ...state, form: { ...state.form, unit: e.target.value } }))} required /></Field>
            <Field label="Available quantity B_r"><input type="number" min="0.01" step="0.1" value={resourceDialog.form.available} onChange={(e) => setResourceDialog((state) => ({ ...state, form: { ...state.form, available: e.target.value } }))} required /></Field>
            <Field label="Security ratio ρ_r" hint="Security stock S_r = ρ_r × B_r. Must be strictly between 0 and 1."><input type="number" min="0.01" max="0.99" step="0.01" value={resourceDialog.form.security_ratio} onChange={(e) => setResourceDialog((state) => ({ ...state, form: { ...state.form, security_ratio: e.target.value } }))} required /></Field>
            <div className="form-note span-2">
              <ShieldIcon size={16} />
              <span>Projected S<sub>r</sub> = {num(Number(resourceDialog.form.security_ratio || 0) * Number(resourceDialog.form.available || 0), 1)} {resourceDialog.form.unit} · usable before reserve = {num(Number(resourceDialog.form.available || 0) * (1 - Number(resourceDialog.form.security_ratio || 0)), 1)} {resourceDialog.form.unit}</span>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
