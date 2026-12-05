export const OPERATIONS = [
  "cutting",
  "sewing",
  "printing",
  "washing",
  "finishing",
  "packing",
];

export function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

export function num(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function money(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value));
}

export function hours(value) {
  return `${num(value, value % 1 === 0 ? 0 : 1)} h`;
}

export function pct(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return `${num(value, digits)}%`;
}

export function dateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function sum(list, selector = (x) => x) {
  return list.reduce((total, item) => total + Number(selector(item) || 0), 0);
}

export function clothingName(data, id) {
  return data?.clothing_types?.find((item) => item.id === id)?.name || id;
}

export function tasksForClothing(data, clothingTypeId) {
  return (data?.tasks || []).filter((task) => task.clothing_type_id === clothingTypeId);
}

export function taskLaborPerUnit(data, clothingTypeId) {
  return sum(
    tasksForClothing(data, clothingTypeId),
    (task) => task.duration_hours_per_unit,
  );
}

export function factoryDemand(data) {
  const byOperation = {};
  let laborHours = 0;
  let units = 0;
  for (const order of data?.orders || []) {
    units += order.quantity;
    const tasks = tasksForClothing(data, order.clothing_type_id);
    for (const task of tasks) {
      laborHours += task.duration_hours_per_unit * order.quantity;
      byOperation[task.operation] =
        (byOperation[task.operation] || 0) + task.duration_hours_per_unit * order.quantity;
    }
  }
  return { byOperation, laborHours, units };
}

export function machineCapacityByOperation(data) {
  const byOperation = {};
  for (const machine of data?.machines || []) {
    for (const operation of machine.operations) {
      byOperation[operation] =
        (byOperation[operation] || 0) + machine.hours_per_day * (data?.parameters?.horizon_days || 0);
    }
  }
  return byOperation;
}

export function regularCapacity(data) {
  const days = data?.parameters?.horizon_days || 0;
  return sum(data?.workers || [], (worker) => worker.max_hours_per_day * days);
}

export function securityStock(resource) {
  return Number(resource.available) * Number(resource.security_ratio);
}

export function operationLabel(operation) {
  return operation ? operation.charAt(0).toUpperCase() + operation.slice(1) : "";
}

export function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
